//! The canary test of the design (ROADMAP P5e): store values nobody else has, use every feature
//! around them, then look for them in everything Pluto writes or answers.

use std::io::Write;
use std::path::Path;
use std::sync::{Arc, Mutex};

use chrono::NaiveDate;
use chrono_tz::Tz;
use zeroize::Zeroizing;

use super::clip::ClipGuard;
use super::tests::MemoryKeys;
use super::*;
use crate::bus::EventBus;
use crate::clock::FakeClock;
use crate::db::Database;
use crate::logging::{self, LogLevel};
use crate::mcp;
use crate::settings_service::SettingsService;
use crate::vault::clip::tests::FakeClip;
use crate::workspace::credentials::{self, CredentialInput};
use crate::workspace::envs::{self, GitState};
use crate::{data, notes};

/// Long enough to be unique, with characters that quoting and encoding would change.
const VALUES: [&str; 2] = [
    "CANARY-7f3a91-value#$\"' \\x",
    "CANARY-7f3a91-from-env-file",
];
const PASSWORD: &str = "CANARY-7f3a91 vault password";
const WRONG: &str = "CANARY-7f3a91 wrong password";
/// In every one of them.
const MARK: &str = "CANARY-7f3a91";

/// The mark as plain text, as Windows text, in hex and in base64 (at each of the three offsets).
fn forms() -> Vec<Vec<u8>> {
    use std::fmt::Write;
    let plain = MARK.as_bytes();
    let wide: Vec<u8> = MARK.encode_utf16().flat_map(u16::to_le_bytes).collect();
    let hex = plain.iter().fold(String::new(), |mut s, b| {
        write!(s, "{b:02x}").unwrap();
        s
    });
    let mut all = vec![
        plain.to_vec(),
        wide,
        hex.to_uppercase().into_bytes(),
        hex.into_bytes(),
    ];
    const ABC: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    for skip in 0..3 {
        let coded = plain[skip..]
            .chunks_exact(3)
            .flat_map(|c| {
                let n = u32::from(c[0]) << 16 | u32::from(c[1]) << 8 | u32::from(c[2]);
                [18, 12, 6, 0].map(|s| ABC[(n >> s & 63) as usize])
            })
            .collect();
        all.push(coded);
    }
    all
}
fn holds(bytes: &[u8]) -> bool {
    forms()
        .iter()
        .any(|f| bytes.windows(f.len()).any(|w| w == f.as_slice()))
}
fn files_holding(dir: &Path) -> Vec<String> {
    let mut found = Vec::new();
    for entry in std::fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            found.extend(files_holding(&path));
        } else if holds(&std::fs::read(&path).unwrap()) {
            found.push(path.file_name().unwrap().to_string_lossy().into_owned());
        }
    }
    found
}

#[derive(Clone, Default)]
struct Log(Arc<Mutex<Vec<u8>>>);
impl Write for Log {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.0.lock().unwrap().extend(bytes);
        Ok(bytes.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

#[tokio::test]
async fn a_stored_value_is_found_nowhere_but_where_it_was_asked_for() {
    let log = Log::default();
    let (subscriber, guard) = logging::build_subscriber(log.clone(), LogLevel::Debug);
    let logging_here = tracing::subscriber::set_default(subscriber);

    let home = tempfile::tempdir().unwrap();
    let project = tempfile::tempdir().unwrap();
    let clock = Arc::new(FakeClock::at_local(
        Tz::UTC,
        NaiveDate::from_ymd_opt(2026, 10, 3).unwrap(),
        12,
        0,
        0,
    ));
    let db = Arc::new(Database::open(&home.path().join("pluto.db"), EventBus::default()).unwrap());
    let vault = Vault::new(home.path(), Arc::new(MemoryKeys::default()), clock.clone());
    let fake = Arc::new(FakeClip::default());
    let clip = ClipGuard::new(fake.clone(), clock.clone());
    // Everything said back to the person, or kept by the page.
    let mut said = String::new();

    // ---- use every feature ----
    vault.create(None, false).unwrap();
    std::fs::write(
        project.path().join(".env"),
        format!("FILE_TOKEN={}\n", VALUES[1]),
    )
    .unwrap();
    let scan = envs::scan(project.path());
    said.push_str(&format!(
        "{scan:?}{}",
        serde_json::to_string(&scan).unwrap()
    ));
    let names = vec!["FILE_TOKEN".to_owned()];
    let mut ids = credentials::add_names(&db, &*clock, "Canary", names.clone())
        .await
        .unwrap();
    let from_file = envs::values_in(project.path(), &names).unwrap();
    let input = CredentialInput {
        project: "Canary".into(),
        name: "API_TOKEN".into(),
        rotate_by: Some("2026-10-20".into()),
        ..CredentialInput::default()
    };
    ids.push((
        credentials::save(&db, &*clock, input).await.unwrap(),
        "API_TOKEN".into(),
    ));
    let put: Vec<(String, Secret)> = vec![
        (ids[0].0.clone(), from_file[0].1.clone().into()),
        (ids[1].0.clone(), Secret::new(VALUES[0].into())),
    ];
    said.push_str(&format!("{put:?}"));
    vault.put(&put).unwrap();
    let all: Vec<String> = ids.iter().map(|(id, _)| id.clone()).collect();
    credentials::changed(&db, &*clock, all, true).await.unwrap();

    clip.copy(vault.get(&ids[1].0).unwrap().unwrap()).unwrap();
    assert!(fake.text.lock().unwrap().as_deref() == Some(VALUES[0]));
    vault
        .set_password(None, Some(&Secret::new(PASSWORD.into())))
        .unwrap();
    for e in [
        vault
            .set_password(Some(&Secret::new(WRONG.into())), None)
            .unwrap_err(),
        vault.unlock(Some(&Secret::new(WRONG.into()))).unwrap_err(),
        vault.get(&ids[0].0).unwrap_err(),
        vault.put(&put).unwrap_err(),
    ] {
        said.push_str(&format!("{e:?}{e}{}", serde_json::to_string(&e).unwrap()));
    }
    vault.unlock(Some(&Secret::new(PASSWORD.into()))).unwrap();
    let long = Secret::new(VALUES[0].repeat(5_000));
    let e = vault.put(&[("x".into(), long)]).unwrap_err();
    said.push_str(&format!("{e:?}"));
    let values: envs::Values = ids
        .iter()
        .map(|(id, name)| {
            (
                name.clone(),
                Zeroizing::new(vault.get(id).unwrap().unwrap().expose().to_owned()),
            )
        })
        .collect();
    let plan = envs::plan(project.path(), &values, vec![], GitState::NoRepo).unwrap();
    said.push_str(&format!(
        "{plan:?}{}",
        serde_json::to_string(&plan).unwrap()
    ));
    envs::write(
        project.path(),
        &values,
        &plan,
        GitState::NoRepo,
        false,
        &|_| Ok(()),
    )
    .unwrap();
    let stale = envs::write(
        project.path(),
        &values,
        &plan,
        GitState::NoRepo,
        false,
        &|_| Ok(()),
    );
    said.push_str(&format!("{:?}", stale.unwrap_err()));
    let bad = vec![("A".to_owned(), Zeroizing::new(format!("{}\0", VALUES[0])))];
    let e = envs::plan(project.path(), &bad, vec![], GitState::NoRepo).unwrap_err();
    said.push_str(&format!("{e:?}"));
    envs::write_example(project.path(), &["API_TOKEN".into(), "FILE_TOKEN".into()]).unwrap();
    let list = credentials::list(&db, &*clock, vault.stored())
        .await
        .unwrap();
    assert!(list.iter().all(|c| c.stored && c.in_env) && list.len() == 2);
    said.push_str(&format!("{list:?}{:?}", vault.status(true).unwrap()));

    // ---- everything Pluto writes or answers ----
    let export = data::export(&db, &*clock, "0.0.0")
        .await
        .unwrap()
        .to_string();
    assert!(export.contains("API_TOKEN"), "names are in an export");
    let hits = notes::search(&db, MARK, false).await.unwrap();
    let assistant = mcp::read::Data {
        settings: Some(Arc::new(SettingsService::new(db.clone(), clock.clone()))),
        db: db.clone(),
        clock: clock.clone(),
    };
    let answers = mcp::tests::all_an_assistant_can_see(assistant, "Canary").await;
    assert!(
        answers.contains("API_TOKEN"),
        "the reminder's name is there"
    );
    // A crash while a value is in hand.
    let crash = std::panic::catch_unwind(|| {
        let value = Secret::new(VALUES[0].into());
        panic!("crashed holding {value:?}");
    })
    .unwrap_err();
    let message = crash.downcast_ref::<String>().unwrap();
    logging::write_crash_report(&home.path().join("logs"), message, None).unwrap();

    drop(logging_here);
    drop(guard); // flushes the log
    for (place, text) in [
        ("what is said back", said.as_bytes()),
        ("the log", &log.0.lock().unwrap()),
        ("an export", export.as_bytes()),
        ("search", format!("{hits:?}").as_bytes()),
        ("an assistant's answers", answers.as_bytes()),
        ("a crash message", message.as_bytes()),
    ] {
        assert!(!holds(text), "a value is in {place}");
    }
    // The database, its journal and backups, the vault, its copy, the crash report.
    assert!(
        home.path().join("pluto.db-wal").exists() && home.path().join("vault.bin.bak").exists()
    );
    assert_eq!(files_holding(home.path()), Vec::<String>::new());
    // The search does find it where the person asked for it, and only there.
    assert_eq!(files_holding(project.path()), [".env"]);

    // ---- and when it is over ----
    clock.advance_ms(clip::HOLD_MS);
    assert!(clip.tick() && fake.text.lock().unwrap().is_none());
    vault.destroy().unwrap();
    data::delete_all(&db, &*clock, "DELETE").await.unwrap();
    assert!(credentials::list(&db, &*clock, vault.stored())
        .await
        .unwrap()
        .is_empty());
    // An export put back brings the names without values, so no vault is missed and a new one
    // can be made.
    let document = serde_json::from_str(&export).unwrap();
    data::import(&db, &*clock, document).await.unwrap();
    let back = credentials::list(&db, &*clock, vault.stored())
        .await
        .unwrap();
    assert!(back.len() == 2 && back.iter().all(|c| !c.stored && c.changed_at.is_none()));
    assert!(!credentials::any_stored(&db).await.unwrap());
    vault.create(None, false).unwrap();
}

#[test]
fn the_search_recognises_every_form() {
    for form in forms() {
        let mut around = b"..".to_vec();
        around.extend(form);
        assert!(holds(&around));
    }
    assert!(!holds(b"CANARY-something else"));
}
