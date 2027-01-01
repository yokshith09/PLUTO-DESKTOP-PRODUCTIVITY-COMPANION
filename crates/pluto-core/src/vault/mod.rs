//! The vault (FR-13): passwords and keys in one encrypted file, `vault.bin`, never in the
//! database. What it protects and what it can't is in `desktop-pet-docs/VAULT_THREAT_MODEL.md`.
//!
//! * A random 256-bit key seals the file. Without a vault password the operating system keeps
//!   that key ([`KeyStore`]); with one, the key is wrapped by the password and nobody else has it.
//! * Unlocked, only the key is in memory. Each value is decrypted when asked for and wiped after.
//! * Nothing here ever starts an empty vault over one that can't be opened.

pub mod clip;
pub mod file;

use std::collections::HashSet;
use std::fmt;
use std::io;
use std::path::Path;
use std::sync::atomic::{AtomicI64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};

use serde::{Deserialize, Deserializer, Serialize};
use zeroize::Zeroizing;

use crate::clock::Clock;
use crate::error::{AppError, Result};
use file::{Damaged, Password, Paths, Step, VaultFile};

pub type Key = Box<Zeroizing<[u8; 32]>>;

/// The longest value (a private key or a certificate fits easily).
pub const VALUE_MAX: usize = 64 * 1024;
pub const PASSWORD_MIN: usize = 8;
const PASSWORD_MAX: usize = 1_000;
pub const LOCK_MINUTES: [i64; 4] = [5, 15, 30, 60];
pub const LOCK_MINUTES_DEFAULT: i64 = 15;
/// The word to type before a vault is thrown away.
pub const ERASE_WORD: &str = "ERASE";

/// A value or a password. It is wiped from memory when dropped, prints as `<redacted>`, and has
/// no `Serialize`: sending one to the page takes a deliberate [`Secret::expose`].
#[derive(Clone)]
pub struct Secret(Zeroizing<String>);

impl Secret {
    pub fn new(value: String) -> Self {
        Self(Zeroizing::new(value))
    }
    pub fn expose(&self) -> &str {
        &self.0
    }
}
impl From<Zeroizing<String>> for Secret {
    fn from(value: Zeroizing<String>) -> Self {
        Self(value)
    }
}
impl fmt::Debug for Secret {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("<redacted>")
    }
}
impl<'de> Deserialize<'de> for Secret {
    fn deserialize<D: Deserializer<'de>>(d: D) -> std::result::Result<Self, D::Error> {
        String::deserialize(d).map(Self::new)
    }
}

/// Where the operating system keeps the vault's key: Windows Credential Manager, the macOS
/// Keychain. In tests, memory. There is no version that writes it to a plain file.
pub trait KeyStore: Send + Sync {
    /// Whether this computer has such a place. Without one, a vault needs a password.
    fn available(&self) -> bool;
    /// `Ok(None)`: the store works and has no such key.
    fn get(&self, vault: &str) -> Result<Option<Key>>;
    fn set(&self, vault: &str, key: &Key) -> Result<()>;
    fn delete(&self, vault: &str) -> Result<()>;
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum VaultState {
    /// Never made (or thrown away on purpose).
    None,
    Locked,
    Open,
    /// The file is gone, though there was one.
    Missing,
    /// The file isn't what Pluto wrote.
    Damaged,
    /// The operating system no longer has its key.
    KeyLost,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct VaultStatus {
    pub state: VaultState,
    pub has_password: bool,
    /// A previous copy is there to put back.
    pub backup: bool,
    /// Whether this computer can keep the key; if not, a vault needs a password.
    pub key_store: bool,
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub lock_minutes: i64,
}

#[derive(Default)]
struct Inner {
    key: Option<Key>,
    /// When a value or the vault was last used.
    used: i64,
    problem: Option<VaultState>,
}

pub struct Vault {
    paths: Paths,
    keys: Arc<dyn KeyStore>,
    clock: Arc<dyn Clock>,
    inner: Mutex<Inner>,
    minutes: AtomicI64,
    /// Stop at this step, as a power cut would.
    #[cfg(test)]
    crash: Mutex<Option<Step>>,
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn locked() -> AppError {
    AppError::conflict("The vault is locked. Unlock it first.")
}
fn damaged() -> AppError {
    AppError::conflict("Pluto won't open the vault file: it was changed or damaged outside Pluto. Nothing was written over it.")
}
fn missing() -> AppError {
    AppError::conflict("The vault file is not where Pluto left it. Pluto has not made a new one.")
}
fn wrong_password() -> AppError {
    AppError::validation("password", "That is not the vault's password.")
}

fn check_new_password(password: &Secret) -> Result<()> {
    if (PASSWORD_MIN..=PASSWORD_MAX).contains(&password.expose().chars().count()) {
        return Ok(());
    }
    Err(AppError::validation(
        "password",
        format!("Use at least {PASSWORD_MIN} characters. Several words in a row work well."),
    ))
}

impl Vault {
    /// `dir`: Pluto's data folder. Reads and writes nothing yet.
    pub fn new(dir: &Path, keys: Arc<dyn KeyStore>, clock: Arc<dyn Clock>) -> Self {
        Self {
            paths: Paths::in_dir(dir),
            keys,
            clock,
            inner: Mutex::default(),
            minutes: AtomicI64::new(LOCK_MINUTES_DEFAULT),
            #[cfg(test)]
            crash: Mutex::new(None),
        }
    }

    fn inner(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|p| p.into_inner())
    }

    /// How long without use until it locks. Anything but the offered choices is the default, so
    /// a changed setting can't keep it open for a year.
    pub fn set_lock_minutes(&self, minutes: Option<i64>) {
        let minutes = minutes
            .filter(|m| LOCK_MINUTES.contains(m))
            .unwrap_or(LOCK_MINUTES_DEFAULT);
        self.minutes.store(minutes, Ordering::Relaxed);
    }

    fn timed_out(&self, inner: &Inner) -> bool {
        let idle = self.clock.now_ms() - inner.used;
        // A clock turned back counts as time gone by.
        !(0..self.minutes.load(Ordering::Relaxed) * 60_000).contains(&idle)
    }

    /// Lock if nobody used it for the set time. `true`: it locked just now.
    pub fn lock_if_idle(&self) -> bool {
        let mut inner = self.inner();
        let lock = inner.key.is_some() && self.timed_out(&inner);
        if lock {
            inner.key = None;
        }
        lock
    }

    /// Wipe the key. `true`: it was open.
    pub fn lock(&self) -> bool {
        self.inner().key.take().is_some()
    }

    pub fn is_open(&self) -> bool {
        let inner = self.inner();
        inner.key.is_some() && !self.timed_out(&inner)
    }

    /// `expected`: the database knows of stored values, so there must be a vault.
    pub fn status(&self, expected: bool) -> Result<VaultStatus> {
        self.lock_if_idle();
        let inner = self.inner();
        let backup = self.paths.backup.exists();
        let mut has_password = false;
        let state = match file::read(&self.paths.file)? {
            None if backup || expected => VaultState::Missing,
            None => VaultState::None,
            Some(bytes) => match VaultFile::parse(&bytes) {
                Err(Damaged) => VaultState::Damaged,
                Ok(f) => {
                    has_password = f.password.is_some();
                    match inner.problem {
                        Some(problem) => problem,
                        None if inner.key.is_some() => VaultState::Open,
                        None => VaultState::Locked,
                    }
                }
            },
        };
        Ok(VaultStatus {
            state,
            has_password,
            backup,
            key_store: self.keys.available(),
            lock_minutes: self.minutes.load(Ordering::Relaxed),
        })
    }

    /// Which records have a value. Works while locked; nothing secret in it.
    pub fn stored(&self) -> HashSet<String> {
        let _one_at_a_time = self.inner();
        file::read(&self.paths.file)
            .ok()
            .flatten()
            .and_then(|b| VaultFile::parse(&b).ok())
            .map(|f| f.records.into_iter().map(|r| r.id).collect())
            .unwrap_or_default()
    }

    fn write(&self, f: &VaultFile, key: &Key, scrub: bool) -> Result<bool> {
        let step = |_at: Step| -> io::Result<()> {
            #[cfg(test)]
            if *self.crash.lock().unwrap() == Some(_at) {
                return Err(io::Error::other("power cut"));
            }
            Ok(())
        };
        Ok(self.paths.write(&f.to_bytes(key), scrub, &step)?)
    }

    /// Make the vault. Refused if there is one, or the remains of one.
    pub fn create(&self, password: Option<&Secret>, expected: bool) -> Result<()> {
        let mut inner = self.inner();
        if self.paths.file.exists() || self.paths.backup.exists() || expected {
            return Err(AppError::conflict(
                "There is already a vault. Pluto won't write a new one over it.",
            ));
        }
        let (mut f, key) = (VaultFile::new(), file::new_key());
        let name = hex(&f.vault_id);
        match password {
            Some(p) => {
                check_new_password(p)?;
                f.password =
                    Some(Password::wrap(p.expose(), &f.vault_id, &key).map_err(|_| {
                        AppError::internal("Pluto could not prepare the vault's key.")
                    })?);
                self.write(&f, &key, false)?;
            }
            None => {
                self.keep_key(&name, &key)?;
                if let Err(e) = self.write(&f, &key, false) {
                    let _ = self.keys.delete(&name);
                    return Err(e);
                }
            }
        }
        *inner = Inner {
            key: Some(key),
            used: self.clock.now_ms(),
            problem: None,
        };
        Ok(())
    }

    /// Give the key to the operating system and make sure it can give it back.
    fn keep_key(&self, name: &str, key: &Key) -> Result<()> {
        if !self.keys.available() {
            return Err(AppError::validation(
                "password",
                "This computer has nowhere safe to keep the vault's key. Set a vault password instead.",
            ));
        }
        self.keys.set(name, key)?;
        if self.keys.get(name)?.is_some_and(|k| **k == ***key) {
            return Ok(());
        }
        let _ = self.keys.delete(name);
        Err(AppError::internal(
            "This computer did not keep the vault's key. Set a vault password instead.",
        ))
    }

    pub fn unlock(&self, password: Option<&Secret>) -> Result<()> {
        let mut inner = self.inner();
        inner.key = None;
        let bytes = file::read(&self.paths.file)?.ok_or_else(missing)?;
        let f = VaultFile::parse(&bytes).map_err(|_| damaged())?;
        let key = match (&f.password, password) {
            (Some(p), Some(typed)) => p
                .unwrap(typed.expose(), &f.vault_id)
                .map_err(|_| damaged())?
                .ok_or_else(wrong_password)?,
            (Some(_), None) => return Err(wrong_password()),
            (None, _) => match self.keys.get(&hex(&f.vault_id))? {
                Some(key) => key,
                None => {
                    inner.problem = Some(VaultState::KeyLost);
                    return Err(AppError::conflict(
                        "The vault can't be opened: this computer no longer has its key.",
                    ));
                }
            },
        };
        if VaultFile::check(&bytes, &key).is_err() {
            inner.problem = Some(VaultState::Damaged);
            return Err(damaged());
        }
        *inner = Inner {
            key: Some(key),
            used: self.clock.now_ms(),
            problem: None,
        };
        Ok(())
    }

    /// Read and check the file with the open key, and count this as using the vault.
    fn with_open<T>(&self, work: impl FnOnce(&mut VaultFile, &Key) -> Result<T>) -> Result<T> {
        let mut inner = self.inner();
        if self.timed_out(&inner) {
            inner.key = None;
        }
        let Some(key) = inner.key.take() else {
            return Err(locked());
        };
        let Some(bytes) = file::read(&self.paths.file)? else {
            return Err(missing());
        };
        let Some(mut f) = VaultFile::check(&bytes, &key)
            .and_then(|()| VaultFile::parse(&bytes))
            .ok()
        else {
            inner.problem = Some(VaultState::Damaged);
            return Err(damaged());
        };
        let done = work(&mut f, &key);
        inner.key = Some(key);
        inner.used = self.clock.now_ms();
        done
    }

    /// One value. `None`: it has none.
    pub fn get(&self, id: &str) -> Result<Option<Secret>> {
        self.with_open(|f, key| f.get(key, id).map_err(|_| damaged()))
    }

    /// Store values, all or none.
    pub fn put(&self, values: &[(String, Secret)]) -> Result<()> {
        if values.iter().any(|(_, v)| v.expose().len() > VALUE_MAX) {
            return Err(AppError::validation(
                "value",
                "That value is too long for the vault (64 KB at most).",
            ));
        }
        self.with_open(|f, key| {
            for (id, value) in values {
                f.put(key, id, value);
            }
            self.write(f, key, false).map(|_| ())
        })
    }

    /// Delete a value, from the previous copy too.
    pub fn remove(&self, id: &str) -> Result<()> {
        self.with_open(|f, key| {
            if !f.has(id) {
                return Ok(());
            }
            f.remove(id);
            self.write(f, key, true).and_then(old_copy_gone)
        })
    }

    /// Set, change or remove the vault password. The vault gets a new key, so an old copy of the
    /// file with the old password opens nothing newer.
    pub fn set_password(&self, current: Option<&Secret>, new: Option<&Secret>) -> Result<()> {
        if let Some(p) = new {
            check_new_password(p)?;
        }
        let (key, clean) = self.with_open(|f, key| {
            let had = f.password.take();
            if let Some(p) = &had {
                let typed = current.ok_or_else(wrong_password)?;
                p.unwrap(typed.expose(), &f.vault_id)
                    .map_err(|_| damaged())?
                    .ok_or_else(wrong_password)?;
            }
            let (new_key, name) = (file::new_key(), hex(&f.vault_id));
            let mut next = VaultFile {
                vault_id: f.vault_id,
                password: None,
                records: Vec::new(),
            };
            for r in &f.records {
                if let Some(value) = f.get(key, &r.id).map_err(|_| damaged())? {
                    next.put(&new_key, &r.id, &value);
                }
            }
            let clean = match new {
                Some(p) => {
                    next.password = Some(
                        Password::wrap(p.expose(), &f.vault_id, &new_key).map_err(|_| {
                            AppError::internal("Pluto could not prepare the vault's key.")
                        })?,
                    );
                    let clean = self.write(&next, &new_key, true)?;
                    // The old key opens nothing any more; leaving it there would be harmless.
                    let _ = self.keys.delete(&name);
                    clean
                }
                None if had.is_none() => return Ok((None, true)),
                None => {
                    self.keep_key(&name, &new_key)?;
                    self.write(&next, &new_key, true).inspect_err(|_| {
                        let _ = self.keys.delete(&name);
                    })?
                }
            };
            Ok((Some(new_key), clean))
        })?;
        if let Some(key) = key {
            self.inner().key = Some(key);
        }
        old_copy_gone(clean)
    }

    /// Put the previous copy back, when the vault file is gone or damaged. What is there now is
    /// kept beside it.
    pub fn restore_backup(&self) -> Result<()> {
        let state = self.status(true)?.state;
        let mut inner = self.inner();
        if !matches!(state, VaultState::Missing | VaultState::Damaged) {
            return Err(AppError::conflict(
                "The vault doesn't need its previous copy.",
            ));
        }
        let usable = file::read(&self.paths.backup)?.is_some_and(|b| VaultFile::parse(&b).is_ok());
        if !usable {
            return Err(AppError::conflict(
                "The previous copy of the vault can't be used either.",
            ));
        }
        self.paths.restore(self.clock.now_ms())?;
        *inner = Inner::default();
        Ok(())
    }

    /// Throw the vault away: the file, its copies and its key.
    pub fn destroy(&self) -> Result<()> {
        let mut inner = self.inner();
        *inner = Inner::default();
        let names: Vec<String> = [&self.paths.file, &self.paths.backup]
            .into_iter()
            .filter_map(|p| VaultFile::parse(&file::read(p).ok()??).ok())
            .map(|f| hex(&f.vault_id))
            .collect();
        self.paths.destroy().map_err(|_| {
            AppError::io("Pluto could not delete the vault file. Another program may be using it.")
        })?;
        for name in names {
            // Without its file the key opens nothing.
            let _ = self.keys.delete(&name);
        }
        Ok(())
    }
}

fn old_copy_gone(clean: bool) -> Result<()> {
    if clean {
        return Ok(());
    }
    Err(AppError::io("That is done, but an older copy, vault.bin.bak in Pluto's data folder, could not be replaced. Delete that file yourself."))
}

#[cfg(test)]
mod canary;
#[cfg(test)]
pub(crate) mod tests;
