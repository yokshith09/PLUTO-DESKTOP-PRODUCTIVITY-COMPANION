//! Non-destructive startup recovery for a damaged SQLite database.
//!
//! Nothing here ever deletes or overwrites the person's data file or its backup. Every swap uses
//! renames (and a synced `.use.part` -> `.use` copy for a chosen backup) so an interrupted step
//! can be finished cleanly at the next start.

use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};

use rusqlite::config::DbConfig;
use rusqlite::{Connection, ErrorCode, OpenFlags};

use super::migrate;

/// What [`set_aside`] moved out of the way.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Aside {
    pub damaged: PathBuf,
    pub backup: Option<PathBuf>,
}

fn side_path(base: &Path, suffix: &str) -> PathBuf {
    let mut name = base.file_name().map(|n| n.to_os_string()).unwrap_or_default();
    name.push(suffix);
    base.with_file_name(name)
}

fn free_path(base: &Path, suffix: &str, also_sidecars: bool) -> PathBuf {
    let mut n = 0u32;
    loop {
        let candidate = if n == 0 {
            side_path(base, suffix)
        } else {
            side_path(base, &format!("{suffix}-{n}"))
        };
        let taken = candidate.exists()
            || (also_sidecars
                && (side_path(&candidate, "-wal").exists()
                    || side_path(&candidate, "-shm").exists()));
        if !taken {
            return candidate;
        }
        n = n.wrapping_add(1);
    }
}

fn is_corrupt_err(err: &rusqlite::Error) -> bool {
    matches!(
        err.sqlite_error_code(),
        Some(ErrorCode::NotADatabase | ErrorCode::DatabaseCorrupt)
    )
}

fn check_readonly(path: &Path) -> std::result::Result<String, rusqlite::Error> {
    let conn = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    // Keep checking a damaged database from checkpointing its WAL when this handle closes.
    let _ = conn.set_db_config(DbConfig::SQLITE_DBCONFIG_NO_CKPT_ON_CLOSE, true);
    conn.query_row("PRAGMA quick_check", [], |row| row.get(0))
}

/// True only when `path` exists and SQLite reports corruption. A newer schema version, a busy
/// file, missing permission or a full disk is not damage.
pub fn is_damaged(path: &Path) -> bool {
    if !path.is_file() {
        return false;
    }
    match check_readonly(path) {
        Ok(verdict) => verdict != "ok",
        Err(err) => is_corrupt_err(&err),
    }
}

fn is_healthy(path: &Path) -> bool {
    path.is_file() && check_readonly(path).is_ok_and(|verdict| verdict == "ok")
}

fn rename_with_sidecars(from: &Path, to: &Path) -> io::Result<()> {
    // The main file last: a `-wal` left behind alone would meet the next, unrelated database.
    let pairs = [
        (side_path(from, "-wal"), side_path(to, "-wal")),
        (side_path(from, "-shm"), side_path(to, "-shm")),
        (from.to_path_buf(), to.to_path_buf()),
    ];
    let mut moved = Vec::new();
    for (src, dst) in pairs {
        if !src.exists() {
            continue;
        }
        if let Err(err) = fs::rename(&src, &dst) {
            for (old_src, old_dst) in moved.into_iter().rev() {
                let _ = fs::rename(old_dst, old_src);
            }
            return Err(err);
        }
        moved.push((src, dst));
    }
    Ok(())
}

fn newest_healthy_backup(path: &Path) -> Option<PathBuf> {
    migrate::backups(path)
        .into_iter()
        .map(|(_, p)| p)
        .find(|p| is_healthy(p))
}

/// Rename `path` (and its `-wal`/`-shm`) to `<path>.damaged-<now_ms>` without deleting or
/// overwriting anything, and rename the newest healthy `<path>.bak-N` to
/// `<path>.backup-<now_ms>` so later backup pruning cannot remove it.
pub fn set_aside(path: &Path, now_ms: i64) -> io::Result<Aside> {
    let damaged = free_path(path, &format!(".damaged-{now_ms}"), true);
    rename_with_sidecars(path, &damaged)?;
    let backup = newest_healthy_backup(path).and_then(|src| {
        let dst = free_path(path, &format!(".backup-{now_ms}"), false);
        match fs::rename(&src, &dst) {
            Ok(()) => Some(dst),
            Err(err) => {
                tracing::warn!(%err, "couldn't set the database backup aside");
                None
            }
        }
    });
    Ok(Aside { damaged, backup })
}

/// Copy `backup` to `<path>.use.part`, sync it, then rename to `<path>.use`. The backup stays.
pub fn choose_backup(path: &Path, backup: &Path) -> io::Result<()> {
    let part = side_path(path, ".use.part");
    let ready = side_path(path, ".use");
    let copy = (|| -> io::Result<()> {
        let mut src = File::open(backup)?;
        let mut dst = File::create(&part)?;
        io::copy(&mut src, &mut dst)?;
        dst.sync_all()?;
        Ok(())
    })();
    if let Err(err) = copy {
        let _ = fs::remove_file(&part);
        return Err(err);
    }
    fs::rename(&part, &ready)
}

/// Finish a pending backup choice before opening the database. Safe to call again if Pluto
/// stopped between any two steps.
pub fn finish_choice(path: &Path, now_ms: i64) -> io::Result<bool> {
    let ready = side_path(path, ".use");
    if !ready.is_file() {
        return Ok(false);
    }
    let wal = side_path(path, "-wal");
    let shm = side_path(path, "-shm");
    if path.exists() || wal.exists() || shm.exists() {
        let replaced = free_path(path, &format!(".replaced-{now_ms}"), true);
        rename_with_sidecars(path, &replaced)?;
    }
    fs::rename(&ready, path)?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{migrate, open_and_migrate, open_connection, MIGRATIONS};

    fn make_db_with_rows(path: &Path, count: usize) {
        let conn = open_and_migrate(path).unwrap();
        for i in 0..count {
            conn.execute(
                "INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, 0)",
                rusqlite::params![format!("k{i}"), format!("value-{}", "x".repeat(200))],
            )
            .unwrap();
        }
        conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
            .unwrap();
    }

    fn read_setting(path: &Path, key: &str) -> String {
        let conn = open_connection(path).unwrap();
        conn.query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| {
            r.get(0)
        })
        .unwrap()
    }

    #[test]
    fn garbage_file_is_damaged_set_aside_keeps_bytes_and_wal_and_fresh_db_opens() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("pluto.db");
        let wal = dir.path().join("pluto.db-wal");
        let garbage = b"not a sqlite database at all".repeat(20);
        let wal_bytes = b"fake wal bytes";
        fs::write(&db, &garbage).unwrap();
        fs::write(&wal, wal_bytes).unwrap();

        assert!(is_damaged(&db));
        let aside = set_aside(&db, 1000).unwrap();
        assert_eq!(aside.damaged, dir.path().join("pluto.db.damaged-1000"));
        assert_eq!(aside.backup, None);
        assert_eq!(fs::read(&aside.damaged).unwrap(), garbage);
        assert_eq!(fs::read(dir.path().join("pluto.db.damaged-1000-wal")).unwrap(), wal_bytes);
        assert!(!db.exists());
        assert!(!wal.exists());

        let fresh = open_and_migrate(&db).unwrap();
        assert_eq!(migrate::user_version(&fresh).unwrap(), MIGRATIONS.last().unwrap().version);
    }

    #[test]
    fn real_database_with_overwritten_pages_is_damaged() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("pluto.db");
        make_db_with_rows(&db, 200);
        let mut bytes = fs::read(&db).unwrap();
        assert!(bytes.len() > 8192, "needs more than one page");
        for b in &mut bytes[4096..8192] {
            *b = 0xff;
        }
        fs::write(&db, &bytes).unwrap();

        assert!(is_damaged(&db));
        let aside = set_aside(&db, 2000).unwrap();
        assert_eq!(fs::read(&aside.damaged).unwrap(), bytes);
    }

    #[test]
    fn healthy_backup_is_chosen_and_opened_with_its_rows() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("pluto.db");
        let bak = dir.path().join("pluto.db.bak-14");
        make_db_with_rows(&bak, 5);
        fs::write(&db, b"corrupt main file").unwrap();

        let aside = set_aside(&db, 3000).unwrap();
        let kept_backup = aside.backup.expect("backup should be offered");
        assert_eq!(kept_backup, dir.path().join("pluto.db.backup-3000"));
        assert!(!bak.exists());

        // Start empty first, then choose the backup and finish on next start.
        drop(open_and_migrate(&db).unwrap());
        choose_backup(&db, &kept_backup).unwrap();
        assert!(kept_backup.is_file(), "backup itself stays");
        assert!(dir.path().join("pluto.db.use").is_file());
        assert!(finish_choice(&db, 4000).unwrap());
        assert!(dir.path().join("pluto.db.replaced-4000").is_file());
        assert!(!dir.path().join("pluto.db.use").exists());
        assert!(read_setting(&db, "k0").starts_with("value-"));
    }

    #[test]
    fn newest_damaged_backup_is_skipped_for_older_healthy_one() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("pluto.db");
        let old_bak = dir.path().join("pluto.db.bak-10");
        let new_bak = dir.path().join("pluto.db.bak-14");
        make_db_with_rows(&old_bak, 2);
        fs::write(&new_bak, b"broken backup").unwrap();
        fs::write(&db, b"broken main").unwrap();

        let aside = set_aside(&db, 5000).unwrap();
        let kept = aside.backup.expect("older healthy backup is offered");
        assert!(read_setting(&kept, "k1").starts_with("value-"));
        assert!(new_bak.is_file(), "broken backup was not deleted");
    }

    #[test]
    fn newer_version_database_is_not_damaged_and_not_touched() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("pluto.db");
        let conn = open_and_migrate(&db).unwrap();
        conn.pragma_update(None, "user_version", 999u32).unwrap();
        conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
            .unwrap();
        drop(conn);
        let before = fs::read(&db).unwrap();

        assert!(!is_damaged(&db));
        let err = open_and_migrate(&db).unwrap_err();
        assert!(err.message.contains("newer version"));
        assert_eq!(fs::read(&db).unwrap(), before);
    }

    #[test]
    fn interrupted_finish_choice_ends_right_at_the_next_call() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("pluto.db");
        let ready = dir.path().join("pluto.db.use");
        let wal = dir.path().join("pluto.db-wal");
        make_db_with_rows(&ready, 3);
        // Simulate stopping after moving `pluto.db` away but before moving `-wal` or `.use`.
        fs::write(&wal, b"stale wal").unwrap();

        assert!(finish_choice(&db, 6000).unwrap());
        assert!(dir.path().join("pluto.db.replaced-6000-wal").is_file());
        assert!(!wal.exists());
        assert!(!ready.exists());
        assert!(read_setting(&db, "k2").starts_with("value-"));
        assert!(!finish_choice(&db, 6001).unwrap());
    }

    #[test]
    fn pruning_never_removes_the_kept_backup() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("pluto.db");
        let kept = dir.path().join("pluto.db.backup-7000");
        make_db_with_rows(&kept, 1);
        for v in 1..=5 {
            fs::write(dir.path().join(format!("pluto.db.bak-{v}")), b"x").unwrap();
        }

        migrate::prune_backups(&db, 2).unwrap();
        assert!(kept.is_file());
        assert!(dir.path().join("pluto.db.bak-5").is_file());
        assert!(dir.path().join("pluto.db.bak-4").is_file());
        assert!(!dir.path().join("pluto.db.bak-3").exists());
    }
}
