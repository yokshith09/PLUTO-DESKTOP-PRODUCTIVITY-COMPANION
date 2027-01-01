use std::collections::HashMap;
use std::fs;

use chrono_tz::Tz;
use tempfile::TempDir;

use super::*;
use crate::clock::FakeClock;
use crate::error::ErrorCode;

/// The operating system's key store, in memory.
#[derive(Default)]
pub(crate) struct MemoryKeys {
    pub kept: Mutex<HashMap<String, [u8; 32]>>,
    pub off: bool,
    /// Says yes and keeps nothing.
    pub forgets: bool,
}
impl KeyStore for MemoryKeys {
    fn available(&self) -> bool {
        !self.off
    }
    fn get(&self, vault: &str) -> Result<Option<Key>> {
        Ok(self
            .kept
            .lock()
            .unwrap()
            .get(vault)
            .map(|k| Box::new(Zeroizing::new(*k))))
    }
    fn set(&self, vault: &str, key: &Key) -> Result<()> {
        if !self.forgets {
            self.kept.lock().unwrap().insert(vault.into(), ***key);
        }
        Ok(())
    }
    fn delete(&self, vault: &str) -> Result<()> {
        self.kept.lock().unwrap().remove(vault);
        Ok(())
    }
}

struct Fixture {
    dir: TempDir,
    keys: Arc<MemoryKeys>,
    clock: Arc<FakeClock>,
    vault: Vault,
}
impl Fixture {
    fn new() -> Self {
        Self::with(MemoryKeys::default())
    }
    fn with(keys: MemoryKeys) -> Self {
        let dir = tempfile::tempdir().unwrap();
        let keys = Arc::new(keys);
        let clock = Arc::new(FakeClock::new(1_000_000_000, Tz::UTC));
        let vault = Vault::new(dir.path(), keys.clone(), clock.clone());
        Self {
            dir,
            keys,
            clock,
            vault,
        }
    }
    /// Pluto starts again.
    fn restart(&mut self) {
        self.vault = Vault::new(self.dir.path(), self.keys.clone(), self.clock.clone());
    }
    fn state(&self) -> VaultState {
        self.vault.status(false).unwrap().state
    }
    fn path(&self, name: &str) -> std::path::PathBuf {
        self.dir.path().join(name)
    }
    fn names(&self) -> Vec<String> {
        let mut all: Vec<String> = fs::read_dir(self.dir.path())
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .collect();
        all.sort();
        all
    }
}
fn s(value: &str) -> Secret {
    Secret::new(value.into())
}
fn one(id: &str, value: &str) -> Vec<(String, Secret)> {
    vec![(id.into(), s(value))]
}
fn value(v: &Vault, id: &str) -> Option<String> {
    v.get(id).unwrap().map(|s| s.expose().to_owned())
}

#[test]
fn a_vault_without_a_password_opens_with_the_computers_key() {
    let mut f = Fixture::new();
    assert_eq!(f.state(), VaultState::None);
    f.vault.create(None, false).unwrap();
    f.vault.put(&one("a", "hunter2")).unwrap();
    assert_eq!(value(&f.vault, "a").as_deref(), Some("hunter2"));
    assert_eq!(value(&f.vault, "b"), None);

    f.restart();
    assert_eq!(f.state(), VaultState::Locked);
    assert!(f.vault.get("a").is_err() && f.vault.put(&one("b", "x")).is_err());
    assert!(f.vault.remove("a").is_err());
    assert_eq!(f.vault.stored(), HashSet::from(["a".to_owned()]));
    f.vault.unlock(None).unwrap();
    assert_eq!(value(&f.vault, "a").as_deref(), Some("hunter2"));
    f.vault.put(&one("a", "changed")).unwrap();
    f.vault.remove("nothing").unwrap();
    f.vault.remove("a").unwrap();
    assert!(f.vault.stored().is_empty());
    assert!(f.vault.lock() && !f.vault.lock());
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        for name in ["vault.bin", "vault.bin.bak"] {
            let mode = fs::metadata(f.path(name)).unwrap().permissions().mode();
            assert_eq!(mode & 0o077, 0, "{name} is for this user only");
        }
    }
}

#[test]
fn with_a_password_only_the_password_opens_it() {
    let mut f = Fixture::new();
    assert!(f.vault.create(Some(&s("short")), false).is_err());
    f.vault.create(Some(&s("correct horse")), false).unwrap();
    f.vault.put(&one("a", "v")).unwrap();
    assert!(
        f.keys.kept.lock().unwrap().is_empty(),
        "the computer has no key"
    );
    f.restart();
    assert!(f.vault.status(false).unwrap().has_password);
    for wrong in [None, Some(s("Correct horse")), Some(s(""))] {
        let err = f.vault.unlock(wrong.as_ref()).unwrap_err();
        assert_eq!(err.code, ErrorCode::Validation);
        assert_eq!(
            f.state(),
            VaultState::Locked,
            "a wrong password breaks nothing"
        );
    }
    f.vault.unlock(Some(&s("correct horse"))).unwrap();
    assert_eq!(value(&f.vault, "a").as_deref(), Some("v"));
}

#[test]
fn setting_changing_and_removing_the_password_makes_a_new_key_each_time() {
    let mut f = Fixture::new();
    f.vault.create(None, false).unwrap();
    f.vault
        .put(&[("a".into(), s("1")), ("b".into(), s("2"))])
        .unwrap();
    let old = f.keys.kept.lock().unwrap().clone();
    let old_file = fs::read(f.path("vault.bin")).unwrap();

    f.vault
        .set_password(None, Some(&s("first password")))
        .unwrap();
    assert!(f.keys.kept.lock().unwrap().is_empty());
    // The key Windows had no longer opens anything here, the backup included.
    let old_key: Key = Box::new(Zeroizing::new(*old.values().next().unwrap()));
    assert!(VaultFile::check(&old_file, &old_key).is_ok());
    for name in ["vault.bin", "vault.bin.bak"] {
        assert!(VaultFile::check(&fs::read(f.path(name)).unwrap(), &old_key).is_err());
    }
    assert_eq!(value(&f.vault, "b").as_deref(), Some("2"), "still open");

    let err = f
        .vault
        .set_password(Some(&s("guess guess")), Some(&s("other password")));
    assert!(err.is_err() && f.vault.set_password(None, None).is_err());
    f.vault
        .set_password(Some(&s("first password")), Some(&s("second password")))
        .unwrap();
    f.restart();
    assert!(f.vault.unlock(Some(&s("first password"))).is_err());
    f.vault.unlock(Some(&s("second password"))).unwrap();

    f.vault
        .set_password(Some(&s("second password")), None)
        .unwrap();
    f.restart();
    assert!(!f.vault.status(false).unwrap().has_password);
    f.vault.unlock(None).unwrap();
    assert_eq!(value(&f.vault, "a").as_deref(), Some("1"));
    f.vault.set_password(None, None).unwrap();
}

#[test]
fn a_computer_without_a_key_store_needs_a_password_and_never_gets_a_plain_file() {
    let f = Fixture::with(MemoryKeys {
        off: true,
        ..MemoryKeys::default()
    });
    assert!(!f.vault.status(false).unwrap().key_store);
    assert!(f.vault.create(None, false).is_err());
    assert!(f.names().is_empty());
    f.vault.create(Some(&s("long enough")), false).unwrap();
    f.vault.put(&one("a", "v")).unwrap();
    assert!(f.vault.set_password(Some(&s("long enough")), None).is_err());
    assert_eq!(
        value(&f.vault, "a").as_deref(),
        Some("v"),
        "nothing changed"
    );
    // One that says yes but keeps nothing is found out before the vault depends on it.
    let f = Fixture::with(MemoryKeys {
        forgets: true,
        ..MemoryKeys::default()
    });
    assert!(f.vault.create(None, false).is_err());
    assert!(f.names().is_empty());
}

#[test]
fn it_locks_after_the_set_time_without_use_and_on_a_clock_turned_back() {
    let f = Fixture::new();
    f.vault.create(None, false).unwrap();
    f.vault.put(&one("a", "v")).unwrap();
    let minute = 60_000;
    f.clock.advance_ms(15 * minute - 1);
    assert!(!f.vault.lock_if_idle());
    f.vault.get("a").unwrap(); // using it starts the time again
    f.clock.advance_ms(15 * minute - 1);
    assert!(!f.vault.lock_if_idle() && f.vault.is_open());
    f.clock.advance_ms(1);
    assert!(!f.vault.is_open());
    assert!(f.vault.lock_if_idle() && !f.vault.lock_if_idle());
    assert!(f.vault.get("a").is_err());

    // Even if nobody called lock_if_idle in time, a late use finds it locked.
    f.vault.unlock(None).unwrap();
    f.clock.advance_ms(15 * minute);
    assert!(f.vault.get("a").is_err());
    f.vault.unlock(None).unwrap();
    f.clock.advance_ms(-1);
    assert!(f.vault.lock_if_idle());

    f.vault.set_lock_minutes(Some(5));
    f.vault.unlock(None).unwrap();
    f.clock.advance_ms(5 * minute);
    assert!(f.vault.lock_if_idle());
    for odd in [None, Some(0), Some(-1), Some(525_600)] {
        f.vault.set_lock_minutes(odd);
        assert_eq!(f.vault.status(false).unwrap().lock_minutes, 15);
    }
    // Looking at the status is not using it.
    f.vault.unlock(None).unwrap();
    f.clock.advance_ms(15 * minute - 1);
    f.state();
    f.vault.stored();
    f.clock.advance_ms(1);
    assert_eq!(f.state(), VaultState::Locked);
}

#[test]
fn a_changed_file_is_refused_never_written_over_and_the_previous_copy_can_be_put_back() {
    let mut f = Fixture::new();
    f.vault.create(None, false).unwrap();
    f.vault.put(&one("a", "one")).unwrap();
    f.vault.put(&one("a", "two")).unwrap();
    let good = fs::read(f.path("vault.bin")).unwrap();
    let mut bad = good.clone();
    let last = bad.len() - 1;
    bad[last] ^= 1;
    fs::write(f.path("vault.bin"), &bad).unwrap();

    // While open, the next use notices, and it closes.
    let err = f.vault.put(&one("b", "x")).unwrap_err();
    assert!(err.message.contains("changed or damaged"));
    assert_eq!(f.state(), VaultState::Damaged);
    f.restart();
    assert!(f.vault.unlock(None).is_err());
    assert_eq!(f.state(), VaultState::Damaged);
    assert!(f.vault.create(None, false).is_err());
    assert_eq!(
        fs::read(f.path("vault.bin")).unwrap(),
        bad,
        "left as it was"
    );

    f.vault.restore_backup().unwrap();
    assert!(f.vault.restore_backup().is_err(), "only when it is needed");
    f.vault.unlock(None).unwrap();
    assert_eq!(value(&f.vault, "a").as_deref(), Some("one"));
    let aside: Vec<_> = f
        .names()
        .into_iter()
        .filter(|n| n.contains("damaged"))
        .collect();
    assert_eq!(aside.len(), 1);
    assert_eq!(fs::read(f.path(&aside[0])).unwrap(), bad);
}

#[test]
fn junk_in_place_of_the_vault_or_its_copy_is_refused() {
    let f = Fixture::new();
    fs::write(f.path("vault.bin"), b"not a vault").unwrap();
    assert_eq!(f.state(), VaultState::Damaged);
    assert!(f.vault.unlock(None).is_err() && f.vault.create(None, false).is_err());
    assert!(f.vault.restore_backup().is_err());
    fs::write(f.path("vault.bin.bak"), b"nor this").unwrap();
    assert!(f.vault.restore_backup().is_err());
    assert_eq!(fs::read(f.path("vault.bin")).unwrap(), b"not a vault");
}

#[test]
fn a_lost_key_is_said_and_never_answered_with_an_empty_vault() {
    let mut f = Fixture::new();
    f.vault.create(None, false).unwrap();
    f.vault.put(&one("a", "v")).unwrap();
    let kept = f.keys.kept.lock().unwrap().clone();
    f.keys.kept.lock().unwrap().clear();
    let before = fs::read(f.path("vault.bin")).unwrap();
    f.restart();
    let err = f.vault.unlock(None).unwrap_err();
    assert!(err.message.contains("no longer has its key"));
    assert_eq!(f.state(), VaultState::KeyLost);
    assert!(f.vault.create(None, false).is_err());
    assert!(f.vault.create(Some(&s("long enough")), false).is_err());
    assert_eq!(fs::read(f.path("vault.bin")).unwrap(), before);
    // Windows found it again: nothing was lost.
    *f.keys.kept.lock().unwrap() = kept;
    f.vault.unlock(None).unwrap();
    assert_eq!(f.state(), VaultState::Open);
    assert_eq!(value(&f.vault, "a").as_deref(), Some("v"));

    // A different key under its name reads as damage, not as an empty vault.
    for k in f.keys.kept.lock().unwrap().values_mut() {
        k[0] ^= 1;
    }
    f.restart();
    assert!(f.vault.unlock(None).is_err());
    assert_eq!(f.state(), VaultState::Damaged);
}

#[test]
fn a_deleted_file_is_missing_not_new() {
    let mut f = Fixture::new();
    f.vault.create(None, false).unwrap();
    f.vault.put(&one("a", "v")).unwrap();
    f.vault.put(&one("a", "v")).unwrap();
    fs::remove_file(f.path("vault.bin")).unwrap();
    assert!(
        f.vault.put(&one("b", "x")).is_err(),
        "not made again while open"
    );
    assert!(!f.path("vault.bin").exists());
    f.restart();
    assert_eq!(f.state(), VaultState::Missing);
    assert!(f.vault.unlock(None).is_err() && f.vault.create(None, false).is_err());
    f.vault.restore_backup().unwrap();
    f.vault.unlock(None).unwrap();
    assert_eq!(value(&f.vault, "a").as_deref(), Some("v"));
    // Both gone: only the database knows there was one.
    fs::remove_file(f.path("vault.bin")).unwrap();
    fs::remove_file(f.path("vault.bin.bak")).unwrap();
    assert_eq!(f.vault.status(true).unwrap().state, VaultState::Missing);
    assert!(f.vault.create(None, true).is_err() && f.vault.restore_backup().is_err());
}

#[test]
fn a_power_cut_at_any_step_leaves_the_old_vault_or_the_new_one() {
    for step in [Step::HalfWritten, Step::Written, Step::BackedUp, Step::Done] {
        let mut f = Fixture::new();
        f.vault.create(None, false).unwrap();
        f.vault.put(&one("a", "old")).unwrap();
        *f.vault.crash.lock().unwrap() = Some(step);
        assert!(f.vault.put(&one("a", "new")).is_err());
        f.restart();
        f.vault.unlock(None).unwrap();
        let expect = if step == Step::Done { "new" } else { "old" };
        assert_eq!(value(&f.vault, "a").as_deref(), Some(expect), "{step:?}");
        // What the cut left behind is cleaned up by the next write.
        f.vault.put(&one("a", "later")).unwrap();
        assert_eq!(value(&f.vault, "a").as_deref(), Some("later"));
        assert_eq!(f.names(), ["vault.bin", "vault.bin.bak"], "{step:?}");
    }
}

#[test]
fn a_power_cut_while_the_password_changes_leaves_one_that_opens() {
    for step in [Step::HalfWritten, Step::Written, Step::BackedUp, Step::Done] {
        for had in [None, Some(s("old password"))] {
            let mut f = Fixture::new();
            f.vault.create(had.as_ref(), false).unwrap();
            f.vault.put(&one("a", "v")).unwrap();
            *f.vault.crash.lock().unwrap() = Some(step);
            let new = s("new password");
            assert!(f.vault.set_password(had.as_ref(), Some(&new)).is_err());
            f.restart();
            let opens = if step == Step::Done {
                Some(&new)
            } else {
                had.as_ref()
            };
            f.vault.unlock(opens).unwrap();
            assert_eq!(value(&f.vault, "a").as_deref(), Some("v"));
        }
    }
}

#[test]
fn a_deleted_value_is_gone_from_the_previous_copy_too() {
    let f = Fixture::new();
    f.vault.create(None, false).unwrap();
    f.vault
        .put(&[("a".into(), s("1")), ("b".into(), s("2"))])
        .unwrap();
    f.vault.put(&one("c", "3")).unwrap();
    f.vault.remove("a").unwrap();
    let copy = VaultFile::parse(&fs::read(f.path("vault.bin.bak")).unwrap()).unwrap();
    assert!(!copy.has("a") && copy.has("b"));
}

#[test]
fn throwing_it_away_removes_files_copies_and_key() {
    let f = Fixture::new();
    f.vault.create(None, false).unwrap();
    f.vault.put(&one("a", "v")).unwrap();
    fs::write(f.path("vault.damaged-1.bin"), b"old").unwrap();
    fs::write(f.path("pluto.db"), b"the database").unwrap();
    f.vault.destroy().unwrap();
    assert_eq!(f.names(), ["pluto.db"]);
    assert!(f.keys.kept.lock().unwrap().is_empty());
    assert_eq!(f.state(), VaultState::None);
    assert!(f.vault.get("a").is_err());
    f.vault.destroy().unwrap(); // nothing there is fine
    f.vault.create(None, false).unwrap();
}

#[test]
fn a_secret_prints_as_redacted_and_a_too_long_one_is_refused() {
    assert_eq!(
        format!("{:?}", one("a", "hunter2")),
        r#"[("a", <redacted>)]"#
    );
    let read: Secret = serde_json::from_str("\"hunter2\"").unwrap();
    assert_eq!(read.expose(), "hunter2");
    let f = Fixture::new();
    f.vault.create(None, false).unwrap();
    assert!(f.vault.put(&one("a", &"x".repeat(VALUE_MAX + 1))).is_err());
}
