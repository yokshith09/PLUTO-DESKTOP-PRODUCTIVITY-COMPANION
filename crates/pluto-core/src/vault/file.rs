//! `vault.bin`: what the bytes mean, and writing them so that a crash never loses the vault.
//!
//! ```text
//! "PLUTOVAULT" version(1) vault_id(16) locked_by(1)
//!   locked_by = 1 (a password): salt(16) memory_kib(4) passes(4) lanes(4) nonce(24) wrapped key(48)
//! count(4), then per record: id_len(1) id nonce(24) len(4) ciphertext
//! nonce(24) seal(16)      <- over every byte before it
//! ```
//!
//! Each value is sealed on its own with the vault's and the record's identity, so one can't be
//! passed off as another; the seal at the end notices anything removed, added or moved.

use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use argon2::{Algorithm, Argon2, Params, Version};
use chacha20poly1305::aead::rand_core::RngCore;
use chacha20poly1305::aead::{Aead, KeyInit, OsRng, Payload};
use chacha20poly1305::{XChaCha20Poly1305, XNonce};
use zeroize::Zeroizing;

use super::{Key, Secret, VALUE_MAX};

const MAGIC: &[u8; 11] = b"PLUTOVAULT\x01";
const NONCE: usize = 24;
const TAG: usize = 16;
/// Lengths are hidden in steps of this many bytes.
const STEP: usize = 64;
/// A file bigger than this isn't ours.
pub const FILE_MAX: u64 = 64 * 1024 * 1024;
const RECORDS_MAX: u32 = 10_000;

/// Something in the file isn't as it was written.
#[derive(Debug, PartialEq, Eq)]
pub struct Damaged;

#[derive(Clone)]
pub struct Password {
    pub salt: [u8; 16],
    pub memory_kib: u32,
    pub passes: u32,
    pub lanes: u32,
    nonce: [u8; NONCE],
    wrapped: Vec<u8>,
}

#[derive(Clone)]
pub struct Record {
    pub id: String,
    nonce: [u8; NONCE],
    data: Vec<u8>,
}

#[derive(Clone)]
pub struct VaultFile {
    pub vault_id: [u8; 16],
    pub password: Option<Password>,
    pub records: Vec<Record>,
}

pub fn random<const N: usize>() -> [u8; N] {
    let mut bytes = [0; N];
    OsRng.fill_bytes(&mut bytes);
    bytes
}

/// On the heap and filled in place, so moving a key about leaves no copies on the stack.
fn blank_key() -> Key {
    Box::new(Zeroizing::new([0; 32]))
}

pub fn new_key() -> Key {
    let mut key = blank_key();
    OsRng.fill_bytes(&mut **key);
    key
}

fn seal(key: &[u8; 32], aad: &[u8], msg: &[u8]) -> ([u8; NONCE], Vec<u8>) {
    // A fresh random nonce every time: 192 bits, so a repeat never happens in practice.
    let nonce = random::<NONCE>();
    let data = XChaCha20Poly1305::new(key.into())
        .encrypt(XNonce::from_slice(&nonce), Payload { msg, aad })
        .expect("sealing bytes in memory cannot fail");
    (nonce, data)
}

fn open(key: &[u8; 32], aad: &[u8], nonce: &[u8; NONCE], msg: &[u8]) -> Option<Zeroizing<Vec<u8>>> {
    XChaCha20Poly1305::new(key.into())
        .decrypt(XNonce::from_slice(nonce), Payload { msg, aad })
        .ok()
        .map(Zeroizing::new)
}

/// What Argon2id costs. 64 MiB and 3 passes: about a third of a second on an ordinary PC.
#[cfg(not(test))]
const COST: (u32, u32, u32) = (64 * 1024, 3, 1);
#[cfg(test)]
const COST: (u32, u32, u32) = (8, 1, 1);

impl Password {
    /// Lock `key` with a password.
    pub fn wrap(password: &str, vault_id: &[u8; 16], key: &Key) -> Result<Self, Damaged> {
        let mut made = Self {
            salt: random(),
            memory_kib: COST.0,
            passes: COST.1,
            lanes: COST.2,
            nonce: [0; NONCE],
            wrapped: Vec::new(),
        };
        let by = made.derive(password)?;
        (made.nonce, made.wrapped) = seal(&by, &made.aad(vault_id), &***key);
        Ok(made)
    }

    fn derive(&self, password: &str) -> Result<Key, Damaged> {
        let mut key = blank_key();
        let params =
            Params::new(self.memory_kib, self.passes, self.lanes, Some(32)).map_err(|_| Damaged)?;
        Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
            .hash_password_into(password.as_bytes(), &self.salt, &mut **key)
            .map_err(|_| Damaged)?;
        Ok(key)
    }

    fn aad(&self, vault_id: &[u8; 16]) -> Vec<u8> {
        let mut aad = b"pluto vault key".to_vec();
        aad.extend(vault_id);
        self.header(&mut aad);
        aad
    }

    fn header(&self, out: &mut Vec<u8>) {
        out.extend(self.salt);
        for n in [self.memory_kib, self.passes, self.lanes] {
            out.extend(n.to_le_bytes());
        }
    }

    /// The vault's key, or `None` for a wrong password.
    pub fn unwrap(&self, password: &str, vault_id: &[u8; 16]) -> Result<Option<Key>, Damaged> {
        let by = self.derive(password)?;
        let Some(plain) = open(&by, &self.aad(vault_id), &self.nonce, &self.wrapped) else {
            return Ok(None);
        };
        let mut key = blank_key();
        if plain.len() != 32 {
            return Err(Damaged);
        }
        key.copy_from_slice(&plain);
        Ok(Some(key))
    }
}

struct Reader<'a>(&'a [u8]);
impl<'a> Reader<'a> {
    fn take(&mut self, n: usize) -> Result<&'a [u8], Damaged> {
        let (head, rest) = self.0.split_at_checked(n).ok_or(Damaged)?;
        self.0 = rest;
        Ok(head)
    }
    fn array<const N: usize>(&mut self) -> Result<[u8; N], Damaged> {
        self.take(N)?.try_into().map_err(|_| Damaged)
    }
    fn number(&mut self) -> Result<u32, Damaged> {
        Ok(u32::from_le_bytes(self.array()?))
    }
}

impl VaultFile {
    /// An empty vault with an identity of its own.
    #[allow(clippy::new_without_default)] // random, so not a default
    pub fn new() -> Self {
        Self {
            vault_id: random(),
            password: None,
            records: Vec::new(),
        }
    }

    /// Read the bytes without a key. What it says is only trusted after [`Self::check`].
    pub fn parse(bytes: &[u8]) -> Result<Self, Damaged> {
        let mut r = Reader(bytes);
        if r.take(MAGIC.len())? != MAGIC {
            return Err(Damaged);
        }
        let vault_id = r.array()?;
        let password = match r.take(1)?[0] {
            0 => None,
            1 => {
                let p = Password {
                    salt: r.array()?,
                    memory_kib: r.number()?,
                    passes: r.number()?,
                    lanes: r.number()?,
                    nonce: r.array()?,
                    wrapped: r.take(32 + TAG)?.to_vec(),
                };
                // A changed file must not make Pluto use all the memory, or run for an hour.
                if p.memory_kib > 256 * 1024 || p.passes > 10 || p.lanes > 4 {
                    return Err(Damaged);
                }
                Some(p)
            }
            _ => return Err(Damaged),
        };
        let count = r.number()?;
        if count > RECORDS_MAX {
            return Err(Damaged);
        }
        let mut records: Vec<Record> = Vec::new();
        for _ in 0..count {
            let id_len = usize::from(r.take(1)?[0]);
            let id = std::str::from_utf8(r.take(id_len)?).map_err(|_| Damaged)?;
            if records.iter().any(|x| x.id == id) {
                return Err(Damaged);
            }
            let nonce = r.array()?;
            let len = r.number()? as usize;
            records.push(Record {
                id: id.to_owned(),
                nonce,
                data: r.take(len)?.to_vec(),
            });
        }
        if r.0.len() != NONCE + TAG {
            return Err(Damaged);
        }
        Ok(Self {
            vault_id,
            password,
            records,
        })
    }

    /// Whether these are exactly the bytes this key wrote.
    pub fn check(bytes: &[u8], key: &Key) -> Result<(), Damaged> {
        let at = bytes.len().checked_sub(NONCE + TAG).ok_or(Damaged)?;
        let nonce: [u8; NONCE] = bytes[at..at + NONCE].try_into().map_err(|_| Damaged)?;
        open(key, &bytes[..at], &nonce, &bytes[at + NONCE..])
            .map(|_| ())
            .ok_or(Damaged)
    }

    pub fn to_bytes(&self, key: &Key) -> Vec<u8> {
        let mut out = MAGIC.to_vec();
        out.extend(self.vault_id);
        match &self.password {
            None => out.push(0),
            Some(p) => {
                out.push(1);
                p.header(&mut out);
                out.extend(p.nonce);
                out.extend(&p.wrapped);
            }
        }
        out.extend((self.records.len() as u32).to_le_bytes());
        for r in &self.records {
            out.push(r.id.len() as u8);
            out.extend(r.id.as_bytes());
            out.extend(r.nonce);
            out.extend((r.data.len() as u32).to_le_bytes());
            out.extend(&r.data);
        }
        let (nonce, tag) = seal(key, &out, b"");
        out.extend(nonce);
        out.extend(tag);
        out
    }

    fn record_aad(&self, id: &str) -> Vec<u8> {
        let mut aad = b"pluto vault value".to_vec();
        aad.extend(self.vault_id);
        aad.extend(id.as_bytes());
        aad
    }

    pub fn has(&self, id: &str) -> bool {
        self.records.iter().any(|r| r.id == id)
    }

    /// Adds or replaces one value. Ids are Pluto's own (at most 255 bytes).
    pub fn put(&mut self, key: &Key, id: &str, value: &Secret) {
        debug_assert!(id.len() <= 255 && value.expose().len() <= VALUE_MAX);
        let value = value.expose().as_bytes();
        let size = (4 + value.len()).next_multiple_of(STEP);
        let mut plain = Zeroizing::new(Vec::with_capacity(size));
        plain.extend((value.len() as u32).to_le_bytes());
        plain.extend(value);
        plain.resize(size, 0);
        let (nonce, data) = seal(key, &self.record_aad(id), &plain);
        self.remove(id);
        self.records.push(Record {
            id: id.to_owned(),
            nonce,
            data,
        });
    }

    /// `None`: there is no such value.
    pub fn get(&self, key: &Key, id: &str) -> Result<Option<Secret>, Damaged> {
        let Some(r) = self.records.iter().find(|r| r.id == id) else {
            return Ok(None);
        };
        let plain = open(key, &self.record_aad(id), &r.nonce, &r.data).ok_or(Damaged)?;
        let mut reader = Reader(&plain);
        let len = reader.number()? as usize;
        let value = std::str::from_utf8(reader.take(len)?).map_err(|_| Damaged)?;
        Ok(Some(Secret::new(value.to_owned())))
    }

    pub fn remove(&mut self, id: &str) {
        self.records.retain(|r| r.id != id);
    }
}

/// The steps of a write, so a test can stop in between like a power cut does.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Step {
    /// The new file is being written beside the old one.
    HalfWritten,
    Written,
    BackedUp,
    Done,
}

pub struct Paths {
    pub file: PathBuf,
    pub backup: PathBuf,
    new: PathBuf,
    dir: PathBuf,
}

/// Damaged files are kept under this name in front of a number, never thrown away silently.
const ASIDE: &str = "vault.damaged-";

impl Paths {
    pub fn in_dir(dir: &Path) -> Self {
        Self {
            file: dir.join("vault.bin"),
            backup: dir.join("vault.bin.bak"),
            new: dir.join("vault.bin.new"),
            dir: dir.to_owned(),
        }
    }

    /// Replace the vault: write beside it, keep the old one as the backup, swap. Whatever
    /// happens in between, `vault.bin` is either the whole old file or the whole new one.
    /// `scrub`: the backup becomes the new file too (a value was deleted, the key changed); if
    /// that fails it is removed. `false`: the vault is written, but the old backup is still there.
    pub fn write(
        &self,
        bytes: &[u8],
        scrub: bool,
        step: &dyn Fn(Step) -> io::Result<()>,
    ) -> io::Result<bool> {
        remove(&self.new)?; // left by an earlier crash
        write_new(&self.new, bytes, step)?;
        step(Step::Written)?;
        if self.file.exists() {
            self.back_up(&fs::read(&self.file)?)?;
        }
        step(Step::BackedUp)?;
        rename(&self.new, &self.file)?;
        self.sync_dir();
        step(Step::Done)?;
        let clean = !scrub || self.back_up(bytes).is_ok() || remove(&self.backup).is_ok();
        self.sync_dir();
        Ok(clean)
    }

    fn back_up(&self, bytes: &[u8]) -> io::Result<()> {
        let new = self.dir.join("vault.bin.bak.new");
        remove(&new)?;
        write_new(&new, bytes, &|_| Ok(()))?;
        rename(&new, &self.backup)
    }

    /// Put the backup back; the file it replaces is kept beside it.
    pub fn restore(&self, now_ms: i64) -> io::Result<()> {
        let bytes = fs::read(&self.backup)?;
        if self.file.exists() {
            rename(&self.file, &self.dir.join(format!("{ASIDE}{now_ms}.bin")))?;
        }
        remove(&self.new)?;
        write_new(&self.new, &bytes, &|_| Ok(()))?;
        rename(&self.new, &self.file)?;
        self.sync_dir();
        Ok(())
    }

    /// Everything the vault ever wrote.
    pub fn destroy(&self) -> io::Result<()> {
        for path in [
            &self.file,
            &self.backup,
            &self.new,
            &self.dir.join("vault.bin.bak.new"),
        ] {
            remove(path)?;
        }
        for entry in fs::read_dir(&self.dir)?.flatten() {
            if entry.file_name().to_string_lossy().starts_with(ASIDE) {
                remove(&entry.path())?;
            }
        }
        Ok(())
    }

    /// The rename itself must reach the disk (Windows does this on its own).
    fn sync_dir(&self) {
        #[cfg(unix)]
        if let Ok(dir) = File::open(&self.dir) {
            let _ = dir.sync_all();
        }
    }
}

fn remove(path: &Path) -> io::Result<()> {
    match fs::remove_file(path) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}

/// An antivirus or a backup program may hold the file for a moment on Windows.
fn rename(from: &Path, to: &Path) -> io::Result<()> {
    let mut tries = 0;
    loop {
        match fs::rename(from, to) {
            Err(e) if tries < 5 && cfg!(windows) && e.kind() == io::ErrorKind::PermissionDenied => {
                tries += 1;
                std::thread::sleep(Duration::from_millis(100));
            }
            done => return done,
        }
    }
}

fn write_new(path: &Path, bytes: &[u8], step: &dyn Fn(Step) -> io::Result<()>) -> io::Result<()> {
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let mut file: File = options.open(path)?;
    let (first, second) = bytes.split_at(bytes.len() / 2);
    file.write_all(first)?;
    step(Step::HalfWritten)?;
    file.write_all(second)?;
    file.sync_all()?;
    drop(file);
    // Read back before it replaces a good file: a failing disk shows itself here.
    if fs::read(path)? != bytes {
        return Err(io::Error::other("the file did not read back as written"));
    }
    Ok(())
}

pub fn read(path: &Path) -> io::Result<Option<Vec<u8>>> {
    match fs::metadata(path) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e),
        // Too big to be ours: handed on as damaged.
        Ok(m) if m.len() > FILE_MAX => return Ok(Some(Vec::new())),
        Ok(_) => {}
    }
    fs::read(path).map(Some)
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use super::*;

    fn filled() -> (VaultFile, Key, Vec<u8>) {
        let (mut f, key) = (VaultFile::new(), new_key());
        f.put(&key, "a", &Secret::new("first".into()));
        f.put(&key, "b", &Secret::new("second".into()));
        let bytes = f.to_bytes(&key);
        (f, key, bytes)
    }

    #[test]
    fn values_come_back_and_the_file_shows_neither_them_nor_their_length() {
        let (_, key, bytes) = filled();
        VaultFile::check(&bytes, &key).unwrap();
        let f = VaultFile::parse(&bytes).unwrap();
        assert_eq!(f.get(&key, "a").unwrap().unwrap().expose(), "first");
        assert!(f.get(&key, "z").unwrap().is_none());
        assert!(!bytes.windows(5).any(|w| w == b"first"));
        assert_eq!(f.records[0].data.len(), f.records[1].data.len());
        for len in [0, 1, 59, 60, 61, VALUE_MAX] {
            let mut f = VaultFile::new();
            f.put(&key, "x", &Secret::new("v".repeat(len)));
            assert_eq!(f.get(&key, "x").unwrap().unwrap().expose().len(), len);
        }
    }

    #[test]
    fn one_changed_byte_anywhere_is_noticed_and_nothing_panics() {
        for with_password in [false, true] {
            let (mut f, key, _) = filled();
            if with_password {
                f.password = Some(Password::wrap("long password", &f.vault_id, &key).unwrap());
            }
            let bytes = f.to_bytes(&key);
            for i in 0..bytes.len() {
                let mut bad = bytes.clone();
                bad[i] ^= 1;
                assert_eq!(VaultFile::check(&bad, &key), Err(Damaged), "byte {i}");
                let _ = VaultFile::parse(&bad);
            }
            for cut in 0..bytes.len() {
                assert!(VaultFile::parse(&bytes[..cut]).is_err(), "cut at {cut}");
                assert_eq!(VaultFile::check(&bytes[..cut], &key), Err(Damaged));
            }
            let mut longer = bytes.clone();
            longer.push(0);
            assert!(VaultFile::parse(&longer).is_err());
        }
    }

    #[test]
    fn a_value_cannot_be_passed_off_as_another_or_moved_to_another_vault() {
        let (mut f, key, _) = filled();
        let ids = (f.records[0].id.clone(), f.records[1].id.clone());
        (f.records[0].id, f.records[1].id) = (ids.1, ids.0);
        assert!(f.get(&key, "a").is_err() && f.get(&key, "b").is_err());
        let (mut f, key, _) = filled();
        f.vault_id = random();
        assert!(f.get(&key, "a").is_err());
        // A dropped record: the rest is intact, the seal over the whole file is not.
        let (f, key, bytes) = filled();
        let mut fewer = f.clone();
        fewer.records.pop();
        let mut forged = fewer.to_bytes(&new_key());
        let at = bytes.len() - NONCE - TAG;
        let from = forged.len() - NONCE - TAG;
        forged[from..].copy_from_slice(&bytes[at..]);
        assert_eq!(VaultFile::check(&forged, &key), Err(Damaged));
    }

    #[test]
    fn a_nonce_is_never_used_twice() {
        let (mut f, key) = (VaultFile::new(), new_key());
        let mut seen = HashSet::new();
        for i in 0..2_000 {
            f.put(&key, "same", &Secret::new("same value".into()));
            assert!(seen.insert(f.records[0].nonce), "round {i}");
            let bytes = f.to_bytes(&key);
            let at = bytes.len() - NONCE - TAG;
            let nonce: [u8; NONCE] = bytes[at..at + NONCE].try_into().unwrap();
            assert!(seen.insert(nonce), "seal, round {i}");
        }
        for _ in 0..200 {
            assert!(seen.insert(Password::wrap("p", &f.vault_id, &key).unwrap().nonce));
        }
    }

    #[test]
    fn a_password_opens_only_its_own_vault_and_a_changed_cost_is_refused() {
        let key = new_key();
        let id = random();
        let p = Password::wrap("correct horse", &id, &key).unwrap();
        assert_eq!(**p.unwrap("correct horse", &id).unwrap().unwrap(), **key);
        assert!(p.unwrap("Correct horse", &id).unwrap().is_none());
        assert!(p.unwrap("correct horse", &random()).unwrap().is_none());
        let f = VaultFile {
            vault_id: id,
            password: Some(Password {
                memory_kib: 4 * 1024 * 1024,
                ..p
            }),
            records: vec![],
        };
        assert!(VaultFile::parse(&f.to_bytes(&key)).is_err());
    }
}
