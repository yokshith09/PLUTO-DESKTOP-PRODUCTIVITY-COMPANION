use super::*;
use crate::db::{Database, MIGRATIONS};
use crate::vault::tests::MemoryKeys;

const SECRET: &str = "Zebra-Quantum-Umbrella";

/// A plain database as 0.7.4 leaves it: every table there, one note and one task with SECRET in
/// them, and a numbered backup.
fn plain(path: &Path) {
    let mut conn = crate::db::open_connection(path).unwrap();
    migrate::migrate(&mut conn, &MIGRATIONS[..14]).unwrap();
    fill(&conn);
    drop(conn);
    fs::copy(path, crate::db::backup_path(path, 13)).unwrap();
}

fn fill(conn: &Connection) {
    conn.execute_batch(&format!(
        "INSERT INTO settings (key, value, updated_at) VALUES ('a', '\"{SECRET}\"', 1);
         INSERT INTO settings (key, value, updated_at) VALUES ('b', '2', 1);
         DELETE FROM settings WHERE key = 'b';
         INSERT INTO settings (key, value, updated_at) VALUES ('c', '3', 1);"
    ))
    .unwrap();
}

fn holds_secret(dir: &Path) -> Vec<String> {
    let mut found = Vec::new();
    for entry in fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        let bytes = fs::read(&path).unwrap();
        if bytes.windows(SECRET.len()).any(|w| w == SECRET.as_bytes()) {
            found.push(path.file_name().unwrap().to_string_lossy().into_owned());
        }
    }
    found
}

async fn value(db: &Database) -> String {
    db.read(|c| {
        Ok(
            c.query_row("SELECT value FROM settings WHERE key = 'a'", [], |r| {
                r.get(0)
            })?,
        )
    })
    .await
    .unwrap()
}

fn start(path: &Path, keys: &MemoryKeys) -> Result<(Database, DataProtection)> {
    open(path, Some(keys), EventBus::default())
}

#[tokio::test]
async fn a_plain_database_and_its_backups_are_encrypted_once_and_nothing_readable_is_left() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("pluto.db");
    plain(&path);
    assert_eq!(holds_secret(dir.path()).len(), 2);
    let keys = MemoryKeys::default();

    let (db, state) = start(&path, &keys).unwrap();
    assert!(state.encrypted && state.reason.is_empty() && state.plain_copies == 0);
    assert!(value(&db).await.contains(SECRET));
    // New text goes through the write-ahead log: encrypted there as well. The update to version
    // 15 happened on the encrypted file, and its backup is encrypted too.
    db.write(|tx| {
        tx.execute(
            "UPDATE settings SET value = ?1 WHERE key = 'c'",
            [format!("\"{SECRET} again\"")],
        )?;
        Ok(((), vec![]))
    })
    .await
    .unwrap();
    assert_eq!(holds_secret(dir.path()), Vec::<String>::new());
    assert!(is_sealed(&crate::db::backup_path(&path, 14)));
    db.shutdown().await;
    let mut left: Vec<_> = fs::read_dir(dir.path())
        .unwrap()
        .map(|e| e.unwrap().file_name().into_string().unwrap())
        .collect();
    left.sort();
    assert_eq!(left, ["pluto.db", "pluto.db.bak-13", "pluto.db.bak-14"]);

    // Every backup opens with the same key.
    let key = keys.get(KEY_NAME).unwrap().unwrap();
    for backup in migrate::backup_files(&path) {
        assert!(opens(&backup, &key));
    }
    // The next start opens it as it is.
    let before = fs::read(&path).unwrap();
    let (db, again) = start(&path, &keys).unwrap();
    assert_eq!(state.id, again.id);
    assert!(value(&db).await.contains(SECRET));
    db.shutdown().await;
    assert_eq!(before, fs::read(&path).unwrap());
}

#[tokio::test]
async fn a_new_database_is_encrypted_from_the_first_byte() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("pluto.db");
    let (db, state) = start(&path, &MemoryKeys::default()).unwrap();
    assert!(state.encrypted);
    db.write(|tx| {
        fill(tx);
        Ok(((), vec![]))
    })
    .await
    .unwrap();
    db.compact().await.unwrap();
    assert!(is_sealed(&path));
    assert!(holds_secret(dir.path()).is_empty());
}

#[tokio::test]
async fn without_a_place_for_the_key_the_data_stays_plain_and_says_so() {
    for keys in [
        MemoryKeys {
            forgets: true,
            ..MemoryKeys::default()
        },
        MemoryKeys {
            off: true,
            ..MemoryKeys::default()
        },
    ] {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("pluto.db");
        plain(&path);
        let (db, state) = start(&path, &keys).unwrap();
        assert!(!state.encrypted);
        assert!(!state.reason.is_empty());
        assert!(value(&db).await.contains(SECRET));
        db.shutdown().await;
        assert!(!is_sealed(&path));
    }
}

#[tokio::test]
async fn a_lost_key_changes_nothing_and_the_saved_recovery_key_opens_it_again() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("pluto.db");
    plain(&path);
    let keys = MemoryKeys::default();
    start(&path, &keys).unwrap().0.shutdown().await;
    let saved = recovery_text(&keys).unwrap();
    let before = fs::read(&path).unwrap();

    // Gone, or a different one (Windows was installed again and Pluto made a new key).
    for other in [None, Some(new_key())] {
        keys.delete(KEY_NAME).unwrap();
        if let Some(key) = &other {
            keys.set(KEY_NAME, key).unwrap();
        }
        let error = start(&path, &keys).err().expect("must not open");
        assert!(error.message.contains(RECOVERY_FILE), "{}", error.message);
        assert_eq!(before, fs::read(&path).unwrap());
    }
    let file = dir.path().join(RECOVERY_FILE);
    fs::write(&file, "Key: not a key").unwrap();
    assert!(start(&path, &keys).is_err());
    assert!(file.exists(), "a file that didn't help is left alone");

    fs::write(&file, saved.as_bytes()).unwrap();
    let (db, state) = start(&path, &keys).unwrap();
    assert!(state.encrypted);
    assert!(value(&db).await.contains(SECRET));
    assert!(!file.exists(), "the key doesn't stay beside what it opens");
    db.shutdown().await;
    start(&path, &keys).unwrap();
}

#[tokio::test]
async fn a_crash_at_any_step_of_the_swap_loses_nothing() {
    // Before the swap, between its two renames, and after it.
    for step in 0..3 {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("pluto.db");
        plain(&path);
        let keys = MemoryKeys::default();
        let key = key_to_use(&keys).unwrap();
        match step {
            0 => fs::write(beside(&path, ".sealing"), b"half a file").unwrap(),
            1 => {
                copy_sealed(&path, &beside(&path, ".sealing"), &key).unwrap();
                fs::rename(&path, beside(&path, ".plain")).unwrap();
                let backup = crate::db::backup_path(&path, 13);
                fs::rename(&backup, beside(&backup, ".plain")).unwrap();
            }
            _ => encrypt(&path, &key).unwrap(),
        }
        let (db, state) = start(&path, &keys).unwrap();
        assert!(state.encrypted, "step {step}");
        assert!(value(&db).await.contains(SECRET), "step {step}");
        db.shutdown().await;
        assert!(holds_secret(dir.path()).is_empty(), "step {step}");
        assert!(crate::db::backup_path(&path, 13).exists(), "step {step}");
    }
}

#[test]
fn a_damaged_plain_database_is_left_exactly_as_found() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("pluto.db");
    plain(&path);
    let mut bytes = fs::read(&path).unwrap();
    for b in bytes.iter_mut().skip(4096).take(8192) {
        *b = 0xAA;
    }
    fs::write(&path, &bytes).unwrap();
    assert!(start(&path, &MemoryKeys::default()).is_err());
    assert_eq!(bytes, fs::read(&path).unwrap());
}

#[test]
fn the_comparison_notices_a_missing_a_changed_and_a_renumbered_row() {
    for spoil in [
        "DELETE FROM sealed.t WHERE x = 2",
        "UPDATE sealed.t SET x = 9 WHERE x = 2",
        "UPDATE sealed.t SET rowid = 77 WHERE x = 2",
        "INSERT INTO sealed.t VALUES (4)",
        "DROP INDEX sealed.i",
    ] {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE t (x); CREATE INDEX i ON t(x); INSERT INTO t VALUES (1),(2),(3);
             DELETE FROM t WHERE x = 1;
             ATTACH ':memory:' AS sealed;
             CREATE TABLE sealed.t (x); CREATE INDEX sealed.i ON t(x);
             INSERT INTO sealed.t (rowid, x) SELECT rowid, x FROM main.t;",
        )
        .unwrap();
        compare(&conn).unwrap();
        conn.execute_batch(spoil).unwrap();
        assert!(compare(&conn).is_err(), "{spoil}");
    }
}

#[test]
fn the_key_is_never_printed_in_an_error() {
    let keys = MemoryKeys::default();
    let key = key_to_use(&keys).unwrap();
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("x.db");
    fs::write(&path, [7u8; 4096]).unwrap();
    let error = find_key(&path, &keys).err().unwrap();
    assert!(!format!("{error:?}").contains(hex(&key).as_str()));
}
