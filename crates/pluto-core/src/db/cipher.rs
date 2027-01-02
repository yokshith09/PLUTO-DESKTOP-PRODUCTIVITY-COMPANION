//! The database encrypted on disk (owner 2027-01-02: "notes and tasks - encrypt them").
//!
//! The whole file, not single columns: titles of notes and tasks are also in reminders, time
//! plans and the daily log, and search has to read them. SQLCipher seals every page, the
//! write-ahead log and the numbered backups with one random 256-bit key. The operating system
//! keeps that key ([`KeyStore`]); the person can save a copy of it ([`recovery_text`]).
//!
//! What this protects: a stolen disk, a copied file, another account on the same computer. What it
//! can't: a program running as the same person, which can ask for the key as Pluto does.
//!
//! Three rules:
//! * **A plain database is never given up before its encrypted copy has been compared with it**,
//!   row by row. If anything goes wrong Pluto stays with the plain file and says so.
//! * **An encrypted database whose key is gone is never replaced by an empty one.** Opening fails
//!   and the message says what to do.
//! * A crash at any point leaves a file the next start can use.

use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};

use rusqlite::Connection;
use serde::Serialize;
use zeroize::Zeroizing;

use super::{migrate, quick_check};
use crate::bus::EventBus;
use crate::error::{AppError, Result};
use crate::vault::file::new_key;
use crate::vault::{Key, KeyStore};

/// The name the key is kept under in the system's key store.
pub const KEY_NAME: &str = "data";
/// The copy a person saves, and the name Pluto looks for in its data folder when the key is gone.
pub const RECOVERY_FILE: &str = "pluto-recovery-key.txt";

const PLAIN_HEADER: &[u8; 16] = b"SQLite format 3\0";

/// What Settings says about it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct DataProtection {
    pub encrypted: bool,
    /// Why not, in a sentence. Empty when it is.
    pub reason: String,
    /// Readable copies of older data still beside the database (Pluto tries again next start).
    pub plain_copies: u32,
    /// Tells this database from another (never secret: the file's first bytes, which are random).
    /// Settings remembers with it for which one the recovery key was saved.
    pub id: String,
}

impl DataProtection {
    fn off(reason: impl Into<String>) -> Self {
        Self {
            encrypted: false,
            reason: reason.into(),
            plain_copies: 0,
            id: String::new(),
        }
    }
}

/// Hand `conn` the key. Must be the first thing said on a connection.
pub(super) fn unlock(conn: &Connection, key: &Key) -> Result<()> {
    conn.execute_batch(&Zeroizing::new(format!("PRAGMA key = {};", *literal(key))))
        .map_err(|_| AppError::db("Pluto couldn't unlock its database."))
}

/// `"x'…'"`: a raw key, so SQLCipher doesn't stretch it like a password (no slower start).
fn literal(key: &Key) -> Zeroizing<String> {
    Zeroizing::new(format!("\"x'{}'\"", *hex(key)))
}

fn hex(key: &Key) -> Zeroizing<String> {
    let mut out = Zeroizing::new(String::with_capacity(64));
    for byte in key.iter() {
        for half in [byte >> 4, byte & 15] {
            out.push(char::from_digit(half.into(), 16).unwrap_or('0'));
        }
    }
    out
}

/// Open the database, encrypting it first if it is still plain and `keys` can keep a key.
/// `keys` is `None` on a system where Pluto doesn't encrypt (yet).
pub fn open(
    path: &Path,
    keys: Option<&dyn KeyStore>,
    bus: EventBus,
) -> Result<(super::Database, DataProtection)> {
    tidy_interrupted(path)?;
    let Some(keys) = keys.filter(|k| k.available()) else {
        let db = super::Database::open(path, bus)?;
        return Ok((
            db,
            DataProtection::off("Pluto doesn't encrypt its data on this kind of computer yet."),
        ));
    };
    let key = if is_sealed(path) {
        find_key(path, keys)?
    } else {
        match key_to_use(keys).and_then(|key| {
            if path.exists() {
                encrypt(path, &key)?;
            }
            Ok(key)
        }) {
            Ok(key) => key,
            Err(error) => {
                tracing::warn!(code = ?error.code, "the database stays unencrypted");
                let db = super::Database::open(path, bus)?;
                return Ok((db, DataProtection::off(error.message)));
            }
        }
    };
    let db = super::Database::open_with(path, Some(&key), bus)?;
    // Only now, with the encrypted one open and checked, does the readable original go.
    let mut plain_copies = 0;
    let old = beside(path, ".plain");
    if old.exists() && fs::remove_file(&old).is_err() {
        plain_copies += 1;
    }
    for backup in migrate::backup_files(path) {
        if !is_sealed(&backup) && encrypt(&backup, &key).is_ok() {
            let _ = fs::remove_file(beside(&backup, ".plain"));
        }
        if !is_sealed(&backup) || beside(&backup, ".plain").exists() {
            plain_copies += 1;
        }
    }
    Ok((
        db,
        DataProtection {
            encrypted: true,
            reason: String::new(),
            plain_copies,
            id: id_of(path),
        },
    ))
}

/// The text of the recovery file, for the person to keep somewhere else.
pub fn recovery_text(keys: &dyn KeyStore) -> Result<Zeroizing<String>> {
    let key = keys
        .get(KEY_NAME)?
        .ok_or_else(|| AppError::db("There is no key to save: Pluto's data isn't encrypted."))?;
    Ok(Zeroizing::new(format!(
        "Pluto recovery key\r\n\r\n\
         Your notes, tasks and everything else in Pluto are encrypted. This key opens them if your\r\n\
         computer loses its own copy, for example after Windows was installed again.\r\n\r\n\
         Key: {}\r\n\r\n\
         Keep this file away from this computer: on a USB stick, printed, or in a password manager.\r\n\
         Anybody who has it and your Pluto data can read the data. Nobody can make you a new one.\r\n\r\n\
         To use it: put this file, with the name {RECOVERY_FILE}, in Pluto's data folder beside\r\n\
         pluto.db and open Pluto. Pluto takes the key and removes the file from that folder.\r\n",
        *hex(&key)
    )))
}

fn read_recovery(text: &str) -> Option<Key> {
    let line = text.lines().find_map(|l| l.trim().strip_prefix("Key:"))?;
    let digits = Zeroizing::new(
        line.chars()
            .filter(|c| !c.is_whitespace())
            .collect::<String>(),
    );
    if digits.len() != 64 || !digits.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let mut key: Key = Box::new(Zeroizing::new([0; 32]));
    for (i, byte) in key.iter_mut().enumerate() {
        *byte = u8::from_str_radix(&digits[i * 2..i * 2 + 2], 16).ok()?;
    }
    Some(key)
}

fn beside(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(suffix);
    path.with_file_name(name)
}

/// Whether the file has content that isn't a plain SQLite database.
fn is_sealed(path: &Path) -> bool {
    let mut head = [0u8; 16];
    fs::File::open(path)
        .and_then(|mut f| f.read_exact(&mut head))
        .is_ok()
        && &head != PLAIN_HEADER
}

fn id_of(path: &Path) -> String {
    let mut head = [0u8; 4];
    let _ = fs::File::open(path).and_then(|mut f| f.read_exact(&mut head));
    format!("{:08x}", u32::from_be_bytes(head))
}

fn opens(path: &Path, key: &Key) -> bool {
    Connection::open(path)
        .map_err(AppError::from)
        .and_then(|c| {
            unlock(&c, key)?;
            Ok(c.query_row("SELECT COUNT(*) FROM sqlite_master", [], |r| {
                r.get::<_, i64>(0)
            })?)
        })
        .is_ok()
}

/// The key for an encrypted database: the system's, or else the recovery file the person put there.
fn find_key(path: &Path, keys: &dyn KeyStore) -> Result<Key> {
    let kept = keys.get(KEY_NAME);
    if let Ok(Some(key)) = &kept {
        if opens(path, key) {
            return Ok(key.clone());
        }
    }
    let file = path.with_file_name(RECOVERY_FILE);
    let saved = fs::read_to_string(&file)
        .map(Zeroizing::new)
        .ok()
        .and_then(|text| read_recovery(&text))
        .filter(|key| opens(path, key));
    if let Some(key) = saved {
        keep(keys, &key)?;
        // The person was told this copy goes: a key beside what it opens protects nothing.
        if fs::remove_file(&file).is_err() {
            tracing::warn!("couldn't remove the recovery key from the data folder");
        }
        return Ok(key);
    }
    kept?;
    let folder = path.parent().unwrap_or(path).display();
    Err(AppError::db(format!(
        "Pluto can't open your data. It is encrypted, and this computer no longer has its key, or the file is damaged. Nothing was changed.\n\nIf you saved a recovery key: put {RECOVERY_FILE} in this folder and open Pluto again.\n{folder}"
    )))
}

/// The key already kept, or a new one that the system has shown it keeps.
fn key_to_use(keys: &dyn KeyStore) -> Result<Key> {
    if let Some(key) = keys.get(KEY_NAME)? {
        return Ok(key);
    }
    let key = new_key();
    keep(keys, &key)?;
    Ok(key)
}

fn keep(keys: &dyn KeyStore, key: &Key) -> Result<()> {
    keys.set(KEY_NAME, key)?;
    match keys.get(KEY_NAME)? {
        Some(back) if **back == ***key => Ok(()),
        _ => Err(AppError::io("This computer did not keep the key.")),
    }
}

/// Finish what a crash or a power cut in the middle of [`encrypt`] left behind. The half-made copy
/// goes; if the original was moved aside and nothing took its place, it comes back.
fn tidy_interrupted(path: &Path) -> Result<()> {
    // By number, not by looking: a backup moved aside is only there under its `.plain` name.
    let backups = (0..=migrate::MIGRATIONS.len() as u32).map(|v| super::backup_path(path, v));
    for target in std::iter::once(path.to_path_buf()).chain(backups) {
        remove_if_there(&beside(&target, ".sealing"))?;
        remove_if_there(&beside(&target, ".sealing-journal"))?;
        let plain = beside(&target, ".plain");
        if !target.exists() && plain.exists() {
            fs::rename(&plain, &target)?;
        }
    }
    Ok(())
}

fn remove_if_there(path: &Path) -> Result<()> {
    if path.exists() {
        fs::remove_file(path)?;
    }
    Ok(())
}

/// Put an encrypted copy in the place of the plain database at `path`. The plain one stays beside
/// it as `<name>.plain` for the caller to remove. On any error `path` is the plain file, untouched.
fn encrypt(path: &Path, key: &Key) -> Result<()> {
    let kept_plain = || {
        AppError::db("Pluto couldn't make an encrypted copy of your data, so it stays as it was. It tries again the next time it starts.")
    };
    let sealed = beside(path, ".sealing");
    remove_if_there(&sealed)?;
    let made = copy_sealed(path, &sealed, key)
        .and_then(|()| {
            // Changes still waiting in a log would be lost with the swap.
            match fs::metadata(beside(path, "-wal")) {
                Ok(log) if log.len() > 0 => Err(kept_plain()),
                _ => Ok(()),
            }
        })
        .and_then(|()| {
            fs::OpenOptions::new()
                .write(true)
                .open(&sealed)?
                .sync_all()?;
            Ok(())
        });
    if made.is_err() || !opens(&sealed, key) {
        let _ = fs::remove_file(&sealed);
        return Err(kept_plain());
    }
    let plain = beside(path, ".plain");
    remove_if_there(&plain)?;
    fs::rename(path, &plain)?;
    if fs::rename(&sealed, path).is_err() {
        fs::rename(&plain, path)?;
        let _ = fs::remove_file(&sealed);
        return Err(kept_plain());
    }
    Ok(())
}

fn copy_sealed(from: &Path, to: &Path, key: &Key) -> Result<()> {
    let to = to
        .to_str()
        .ok_or_else(|| AppError::io("The data folder path isn't valid text."))?;
    let conn = Connection::open(from)?;
    // Off while copying: tables arrive one by one, children sometimes before their parents.
    conn.pragma_update(None, "foreign_keys", false)?;
    quick_check(&conn)?;
    let version = migrate::user_version(&conn)?;
    let attach = Zeroizing::new(format!("ATTACH ?1 AS sealed KEY {}", *literal(key)));
    conn.execute(&attach, [to])?;
    conn.query_row("SELECT sqlcipher_export('sealed')", [], |_| Ok(()))?;
    conn.pragma_update(Some("sealed"), "user_version", version)?;
    compare(&conn)?;
    conn.execute_batch("DETACH sealed")?;
    conn.close().map_err(|(_, e)| AppError::from(e))
}

/// Every table, index, trigger and row of `main` is in `sealed`, and nothing else is.
fn compare(conn: &Connection) -> Result<()> {
    let differs = || AppError::db("The encrypted copy is not the same as the original.");
    let number = |sql: &str| conn.query_row(sql, [], |r| r.get::<_, i64>(0));
    let same = |columns: &str, table: &str| -> Result<bool> {
        let missing = number(&format!(
            "SELECT COUNT(*) FROM (SELECT {columns} FROM main.{table} EXCEPT SELECT {columns} FROM sealed.{table})"
        ))?;
        let here = number(&format!("SELECT COUNT(*) FROM main.{table}"))?;
        let there = number(&format!("SELECT COUNT(*) FROM sealed.{table}"))?;
        Ok(missing == 0 && here == there)
    };
    if !same("type, name, tbl_name, sql", "sqlite_master")? {
        return Err(differs());
    }
    let mut stmt =
        conn.prepare("SELECT name, wr FROM pragma_table_list WHERE schema = 'main' AND type = 'table' AND name NOT IN ('sqlite_schema', 'sqlite_master')")?;
    let tables = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, bool>(1)?)))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    for (name, without_rowid) in tables {
        let table = format!("\"{}\"", name.replace('"', "\"\""));
        // Row numbers too: other tables may point at them.
        let columns = if without_rowid { "*" } else { "rowid, *" };
        if !same(columns, &table)? {
            return Err(differs());
        }
    }
    let verdict: String = conn.query_row("PRAGMA sealed.quick_check", [], |r| r.get(0))?;
    if verdict == "ok" {
        Ok(())
    } else {
        Err(differs())
    }
}

#[cfg(test)]
#[path = "cipher_tests.rs"]
mod tests;
