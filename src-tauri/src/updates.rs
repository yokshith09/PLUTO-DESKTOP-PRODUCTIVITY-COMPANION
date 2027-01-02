//! Automatic updates, the shell half (FR-36); the rules are `pluto_core::updates`, and the
//! owner's steps are in `desktop-pet-docs/UPDATES.md`.
//!
//! What it asks: one file, `latest.json`, from Pluto's own releases on GitHub, once a day and on
//! "Check now". Nothing about you or your data is in the request. A newer version is downloaded
//! only after you press Download (or switched that on), checked against the public key built into
//! this app, and installed only when you press Restart now.
//!
//! Nothing here runs, and nothing is asked, in a build without a real public key
//! (`plugins.updater.pubkey` in `tauri.conf.json`) or in the Microsoft Store
//! copy (`store.rs`): its folder is locked, and the Store does its own updates.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use base64::Engine;
use pluto_core::clock::Clock;
use pluto_core::error::{AppError, Result};
use pluto_core::settings_service::SettingsService;
use pluto_core::updates::{self, Checks, UpdatePhase, UpdateStatus};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager, Runtime};
use tauri_plugin_updater::{Error, Update, UpdaterExt};

/// Told to every window when the status changes.
pub const EVENT: &str = "pluto://update";
/// Let the app finish starting before the first look.
const FIRST_DELAY: Duration = Duration::from_secs(60);
/// How often it wonders whether a day has passed (a computer that slept catches up within this).
const WONDER: Duration = Duration::from_secs(60 * 60);
const ASK_TIMEOUT: Duration = Duration::from_secs(20);
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(30 * 60);

struct Known {
    status: UpdateStatus,
    update: Option<Update>,
}

/// The one update Pluto knows about, if any.
pub struct Updates {
    known: Mutex<Known>,
    /// One look, download or install at a time.
    busy: tokio::sync::Mutex<()>,
    /// Where a downloaded version waits for its restart.
    dir: PathBuf,
    settings: Arc<SettingsService>,
    clock: Arc<dyn Clock>,
}

impl Updates {
    fn known(&self) -> MutexGuard<'_, Known> {
        self.known.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn status(&self) -> UpdateStatus {
        self.known().status.clone()
    }

    fn package(&self, version: &str) -> PathBuf {
        self.dir.join(format!("pluto-{version}.package"))
    }

    async fn switched_on(&self, key: &str) -> bool {
        let all = self.settings.get_all().await.unwrap_or_default();
        all.get(key).and_then(Value::as_bool).unwrap_or(false)
    }
}

/// Whether `pubkey` (as `tauri signer generate` writes it) is a real key. Empty text, a
/// placeholder or half a key is not, and leaves updates off.
pub fn key_is_set(pubkey: &str) -> bool {
    base64::engine::general_purpose::STANDARD
        .decode(pubkey)
        .ok()
        .and_then(|bytes| String::from_utf8(bytes).ok())
        .is_some_and(|text| minisign_verify::PublicKey::decode(&text).is_ok())
}

/// Whether this copy updates itself.
fn phase_of_build(from_store: bool, pubkey: &str) -> UpdatePhase {
    match from_store {
        true => UpdatePhase::Store,
        false if key_is_set(pubkey) => UpdatePhase::Idle,
        false => UpdatePhase::Off,
    }
}

/// Set updates up. The updater is only added to the app when this build can use it, and it only
/// asks by itself when `ask_daily` is true (never in test runs with their own data folder).
pub fn start<R: Runtime>(
    app: &AppHandle<R>,
    settings: Arc<SettingsService>,
    clock: Arc<dyn Clock>,
    data_dir: &Path,
    ask_daily: bool,
) -> tauri::Result<()> {
    let pubkey = app
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|c| c.get("pubkey"))
        .and_then(Value::as_str)
        .unwrap_or_default();
    let phase = phase_of_build(crate::store::family().is_some(), pubkey);
    let current = app.package_info().version.to_string();
    let dir = data_dir.join("updates");
    app.manage(Updates {
        known: Mutex::new(Known {
            status: UpdateStatus::new(phase, &current),
            update: None,
        }),
        busy: tokio::sync::Mutex::new(()),
        dir: dir.clone(),
        settings,
        clock,
    });
    clear_old(&dir, &current);
    if phase != UpdatePhase::Idle {
        tracing::debug!(?phase, "Pluto doesn't update itself in this build");
        return Ok(());
    }
    app.plugin(tauri_plugin_updater::Builder::new().build())?;
    if ask_daily {
        let app = app.clone();
        tauri::async_runtime::spawn(pluto_core::supervise::supervise("updates", move || {
            let app = app.clone();
            async move {
                tokio::time::sleep(FIRST_DELAY).await;
                let mut since_start = true;
                while !crate::shutdown::begun() {
                    look_if_due(&app, since_start).await;
                    since_start = false;
                    tokio::time::sleep(WONDER).await;
                }
            }
        }));
    }
    Ok(())
}

/// The daily look, if it is switched on and a day has passed.
async fn look_if_due<R: Runtime>(app: &AppHandle<R>, since_start: bool) {
    let updates = app.state::<Updates>();
    if !updates.switched_on("updates.check").await {
        return;
    }
    let checks = read_checks(&updates).await;
    let current = updates.status().current;
    if checks.due(updates.clock.now_ms(), &current, since_start) {
        check(app).await;
    }
}

async fn read_checks(updates: &Updates) -> Checks {
    Checks::read(
        updates
            .settings
            .get_pref(updates::PREF)
            .await
            .unwrap_or_default(),
    )
}

/// Remove downloads this version no longer needs (it is that version, or a newer one).
fn clear_old(dir: &Path, current: &str) {
    let Ok(files) = std::fs::read_dir(dir) else {
        return;
    };
    for file in files.flatten() {
        let name = file.file_name();
        let version = name
            .to_str()
            .and_then(|n| n.strip_prefix("pluto-")?.strip_suffix(".package"));
        if !version.is_some_and(|v| updates::is_newer(v, current)) {
            let _ = std::fs::remove_file(file.path());
        }
    }
}

/// Change the status and tell the windows.
fn say<R: Runtime>(app: &AppHandle<R>, change: impl FnOnce(&mut Known)) -> UpdateStatus {
    let updates = app.state::<Updates>();
    let status = {
        let mut known = updates.known();
        change(&mut known);
        known.status.clone()
    };
    let _ = app.emit(EVENT, &status);
    status
}

/// What went wrong, for Settings.
fn in_words(error: &Error) -> &'static str {
    match error {
        Error::Reqwest(_) | Error::Network(_) => {
            "Couldn't reach GitHub. Pluto will try again later."
        }
        Error::ReleaseNotFound => "GitHub has no update information yet.",
        Error::TargetNotFound(_) | Error::TargetsNotFound(_) => {
            "The newest version isn't made for this kind of computer."
        }
        Error::Minisign(_)
        | Error::Base64(_)
        | Error::SignatureUtf8(_)
        | Error::MissingSignedVersion
        | Error::SignedVersionMismatch { .. } => {
            "The download isn't signed by Pluto's maker, so it was thrown away. Nothing was changed."
        }
        _ => "That didn't work. You can download Pluto from its website instead.",
    }
}

/// Ask GitHub for the newest version. Does nothing in a build without updates, or while
/// something else is going on.
pub async fn check<R: Runtime>(app: &AppHandle<R>) -> UpdateStatus {
    let updates = app.state::<Updates>();
    let before = updates.status();
    if matches!(before.phase, UpdatePhase::Off | UpdatePhase::Store) {
        return before;
    }
    let Ok(one_at_a_time) = updates.busy.try_lock() else {
        return updates.status();
    };
    say(app, |k| {
        k.status.phase = UpdatePhase::Checking;
        k.status.error = None;
    });
    let answer = async {
        app.updater_builder()
            .timeout(ASK_TIMEOUT)
            .build()?
            .check()
            .await
    }
    .await;

    let now = updates.clock.now_ms();
    let mut checks = read_checks(&updates).await;
    checks.record(
        now,
        answer
            .as_ref()
            .ok()
            .map(|found| found.as_ref().map(|u| u.version.clone())),
    );
    let _ = updates
        .settings
        .set_pref(updates::PREF, json!(checks))
        .await;

    let status = match answer {
        Err(error) => {
            // Quiet: only Settings shows it, and what was known before still holds.
            tracing::info!(%error, "couldn't check for a newer Pluto");
            say(app, |k| {
                k.status.phase = before.phase;
                k.status.error = Some(in_words(&error).to_owned());
            })
        }
        Ok(None) => say(app, |k| {
            k.update = None;
            k.status = UpdateStatus::new(UpdatePhase::Idle, &before.current);
            k.status.checked_at = Some(now);
        }),
        Ok(Some(update)) => {
            tracing::info!(version = %update.version, "a newer Pluto is out");
            let ready = waiting_package(&updates, &update).await;
            say(app, |k| {
                k.status = UpdateStatus::new(
                    if ready {
                        UpdatePhase::Ready
                    } else {
                        UpdatePhase::Available
                    },
                    &before.current,
                );
                k.status.version = Some(update.version.clone());
                k.status.notes = update.body.as_deref().and_then(updates::clean_notes);
                k.status.checked_at = Some(now);
                k.update = Some(update);
            })
        }
    };
    drop(one_at_a_time);
    if status.phase == UpdatePhase::Available && updates.switched_on("updates.auto_download").await
    {
        return download(app).await;
    }
    status
}

/// Whether `update` was already downloaded and is still exactly what was signed.
async fn waiting_package(updates: &Updates, update: &Update) -> bool {
    let (path, update) = (updates.package(&update.version), update.clone());
    tokio::task::spawn_blocking(move || {
        let Ok(bytes) = std::fs::read(&path) else {
            return false;
        };
        let good = update.verify(&bytes).is_ok();
        if !good {
            let _ = std::fs::remove_file(&path);
        }
        good
    })
    .await
    .unwrap_or(false)
}

/// Download the version found and check its signature. The person asked for this, or switched
/// automatic downloads on.
pub async fn download<R: Runtime>(app: &AppHandle<R>) -> UpdateStatus {
    let updates = app.state::<Updates>();
    let Ok(_one_at_a_time) = updates.busy.try_lock() else {
        return updates.status();
    };
    let update = {
        let known = updates.known();
        match (&known.status.phase, &known.update) {
            (UpdatePhase::Available, Some(update)) => update.clone(),
            _ => return known.status.clone(),
        }
    };
    say(app, |k| {
        k.status.phase = UpdatePhase::Downloading;
        k.status.percent = None;
        k.status.error = None;
    });
    let mut update = update;
    update.timeout = Some(DOWNLOAD_TIMEOUT);
    let (mut got, mut shown) = (0u64, None);
    let progress = |chunk: usize, total: Option<u64>| {
        got += chunk as u64;
        let percent = total
            .filter(|t| *t > 0)
            .map(|t| (got * 100 / t).min(100) as u8);
        if percent != shown {
            shown = percent;
            say(app, |k| k.status.percent = percent);
        }
    };
    let problem = match update.download(progress, || {}).await {
        // `download` has checked the signature.
        Ok(bytes) => match keep(&updates, &update.version, bytes).await {
            Ok(()) => None,
            Err(error) => {
                tracing::warn!(%error, "couldn't keep the downloaded update");
                Some("There wasn't room to save the download.")
            }
        },
        Err(error) => {
            tracing::warn!(%error, "couldn't download the update");
            Some(in_words(&error))
        }
    };
    say(app, |k| {
        k.status.percent = None;
        k.status.error = problem.map(str::to_owned);
        k.status.phase = if problem.is_none() {
            UpdatePhase::Ready
        } else {
            UpdatePhase::Available
        };
    })
}

/// Keep the package in the data folder until the restart, in place of any earlier one.
async fn keep(updates: &Updates, version: &str, bytes: Vec<u8>) -> std::io::Result<()> {
    let (dir, path) = (updates.dir.clone(), updates.package(version));
    tokio::task::spawn_blocking(move || {
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir)?;
        let half = path.with_extension("half");
        std::fs::write(&half, bytes)?;
        std::fs::rename(half, path)
    })
    .await
    .unwrap_or_else(|error| Err(std::io::Error::other(error)))
}

/// Install the downloaded version and start it. Only ever called because the person pressed
/// "Restart now". Pluto saves and closes first, the same way as every other exit (`shutdown.rs`).
pub async fn install<R: Runtime>(app: &AppHandle<R>) -> UpdateStatus {
    let updates = app.state::<Updates>();
    let Ok(_one_at_a_time) = updates.busy.try_lock() else {
        return updates.status();
    };
    let version = {
        let known = updates.known();
        match (&known.status.phase, &known.update) {
            (UpdatePhase::Ready, Some(update)) => update.version.clone(),
            _ => return known.status.clone(),
        }
    };
    say(app, |k| {
        k.status.phase = UpdatePhase::Installing;
        k.status.error = None;
    });
    let path = updates.package(&version);
    let (handle, file) = (app.clone(), path.clone());
    let done = tokio::task::spawn_blocking(move || -> std::result::Result<(), Error> {
        let bytes = std::fs::read(&file)?;
        let closing = handle.clone();
        let update = handle
            .updater_builder()
            // Windows: the installer is about to replace this program, which ends right after.
            .on_before_exit(move || {
                crate::shutdown::run_from_anywhere(&closing);
                closing.cleanup_before_exit();
            })
            .build()?
            .restore_update(
                handle
                    .state::<Updates>()
                    .known()
                    .update
                    .as_ref()
                    .map(|u| u.raw_json.clone())
                    .unwrap_or_default(),
            )?
            .ok_or(Error::ReleaseNotFound)?;
        // Checks the signature again: the file was on disk in between.
        update.install(bytes)
    })
    .await;
    let error = match done {
        Ok(Ok(())) => {
            // macOS: the new app is in place; start it.
            app.request_restart();
            return updates.status();
        }
        Ok(Err(error)) => error,
        Err(error) => Error::Io(std::io::Error::other(error)),
    };
    tracing::warn!(%error, "couldn't install the update");
    if crate::shutdown::begun() {
        // Pluto had already saved and closed its database, then the installer didn't start (for
        // example "No" to Windows' question). Start the version that is still here.
        app.request_restart();
        return updates.status();
    }
    let _ = std::fs::remove_file(&path);
    say(app, |k| {
        k.status.phase = UpdatePhase::Available;
        k.status.error = Some(in_words(&error).to_owned());
    })
}

// ---- commands, for the dashboard only (window_policy.rs) -------------------------------------

#[tauri::command]
pub fn update_status(updates: tauri::State<'_, Updates>) -> UpdateStatus {
    updates.status()
}

#[tauri::command]
pub async fn update_check(app: AppHandle) -> Result<UpdateStatus> {
    Ok(check(&app).await)
}

#[tauri::command]
pub async fn update_download(app: AppHandle) -> Result<UpdateStatus> {
    Ok(download(&app).await)
}

#[tauri::command]
pub async fn update_install(app: AppHandle) -> Result<UpdateStatus> {
    let status = install(&app).await;
    match (status.phase, status.error.clone()) {
        (UpdatePhase::Available, Some(error)) => Err(AppError::validation("update", error)),
        _ => Ok(status),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_config_has_no_key_or_a_whole_one() {
        let config: Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let updater = &config["plugins"]["updater"];
        let key = updater["pubkey"].as_str().unwrap();
        assert!(
            key.is_empty() || key_is_set(key),
            "the public key in tauri.conf.json was not pasted whole (UPDATES.md, step 2)"
        );
        // An old release can't be passed off as a new one.
        assert_eq!(updater["requireSignedVersion"], true);
        assert!(updater.get("allowDowngrades").is_none());
        for endpoint in updater["endpoints"].as_array().unwrap() {
            assert!(endpoint
                .as_str()
                .unwrap()
                .starts_with("https://github.com/"));
        }
    }

    #[test]
    fn a_placeholder_is_not_a_key() {
        for not_a_key in ["", " ", "PASTE_YOUR_PUBLIC_KEY_HERE", "dW50cnVzdGVk"] {
            assert!(!key_is_set(not_a_key), "{not_a_key:?}");
            assert_eq!(phase_of_build(false, not_a_key), UpdatePhase::Off);
        }
    }
}

/// The updater itself, against a small server on this computer and keys made on the spot.
#[cfg(all(test, not(windows)))]
mod against_a_server {
    use std::io::{Read, Write};
    use std::net::TcpListener;

    use minisign::KeyPair;
    use pluto_core::bus::EventBus;
    use pluto_core::clock::FakeClock;
    use pluto_core::db::Database;
    use tauri::test::{mock_builder, mock_context, noop_assets, MockRuntime};

    use super::*;

    const T0: i64 = 1_760_000_000_000;
    const PACKAGE: &[u8] = b"the new Pluto";

    fn base64(text: &str) -> String {
        base64::engine::general_purpose::STANDARD.encode(text)
    }

    fn sign(keys: &KeyPair, package: &[u8], version: &str) -> String {
        let trusted = format!("timestamp:1\tfile:pluto\tversion:{version}");
        let signature =
            minisign::sign(Some(&keys.pk), &keys.sk, package, Some(&trusted), None).unwrap();
        base64(&signature.to_string())
    }

    /// Stands in for GitHub; remembers what it was asked.
    struct Server {
        asked: Arc<Mutex<Vec<String>>>,
        base: String,
        latest: Arc<Mutex<String>>,
        package: Arc<Mutex<Vec<u8>>>,
    }

    impl Server {
        fn new() -> Self {
            let listener = TcpListener::bind("127.0.0.1:0").unwrap();
            let base = format!("http://{}", listener.local_addr().unwrap());
            let server = Self {
                asked: Arc::default(),
                base,
                latest: Arc::default(),
                package: Arc::new(Mutex::new(PACKAGE.to_vec())),
            };
            let (asked, latest, package) = (
                server.asked.clone(),
                server.latest.clone(),
                server.package.clone(),
            );
            std::thread::spawn(move || {
                for stream in listener.incoming() {
                    let mut stream = stream.unwrap();
                    let mut request = [0u8; 4096];
                    let n = stream.read(&mut request).unwrap_or(0);
                    let request = String::from_utf8_lossy(&request[..n]).to_string();
                    let path = request.split(' ').nth(1).unwrap_or("").to_owned();
                    let body = match path.as_str() {
                        "/latest.json" => latest.lock().unwrap().clone().into_bytes(),
                        "/package" => package.lock().unwrap().clone(),
                        _ => vec![],
                    };
                    asked.lock().unwrap().push(request);
                    let found = if body.is_empty() {
                        "404 Not Found"
                    } else {
                        "200 OK"
                    };
                    let head = format!(
                        "HTTP/1.1 {found}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                        body.len()
                    );
                    let _ = stream.write_all(head.as_bytes());
                    let _ = stream.write_all(&body);
                }
            });
            server
        }

        fn announce(&self, version: &str, signature: &str) {
            let target = tauri_plugin_updater::target().unwrap();
            *self.latest.lock().unwrap() = json!({
                "version": version,
                "notes": "Faster.\nCalmer.",
                "platforms": { target: { "signature": signature, "url": format!("{}/package", self.base) } }
            })
            .to_string();
        }

        fn paths(&self) -> Vec<String> {
            let asked = self.asked.lock().unwrap();
            asked
                .iter()
                .map(|r| r.split(' ').nth(1).unwrap_or("").to_owned())
                .collect()
        }
    }

    struct Pluto {
        app: tauri::App<MockRuntime>,
        settings: Arc<SettingsService>,
        clock: Arc<FakeClock>,
        dir: tempfile::TempDir,
    }

    /// Pluto 0.8.0 with `pubkey` built in, looking at `server`.
    fn pluto(server: &Server, pubkey: &str) -> Pluto {
        let mut context = mock_context(noop_assets());
        context.package_info_mut().version = "0.8.0".parse().unwrap();
        context.config_mut().plugins.0.insert(
            "updater".into(),
            json!({
                "pubkey": pubkey,
                "endpoints": [format!("{}/latest.json", server.base)],
                "requireSignedVersion": true
            }),
        );
        let app = mock_builder().build(context).unwrap();
        let dir = tempfile::tempdir().unwrap();
        let clock = Arc::new(FakeClock::new(T0, chrono_tz::Tz::UTC));
        let db = Database::open(&dir.path().join("pluto.db"), EventBus::default()).unwrap();
        let settings = Arc::new(SettingsService::new(Arc::new(db), clock.clone()));
        start(
            app.handle(),
            settings.clone(),
            clock.clone(),
            dir.path(),
            false,
        )
        .unwrap();
        Pluto {
            app,
            settings,
            clock,
            dir,
        }
    }

    fn keys() -> (KeyPair, String) {
        let keys = KeyPair::generate_unencrypted_keypair().unwrap();
        let public = base64(&keys.pk.to_box().unwrap().to_string());
        assert!(key_is_set(&public));
        (keys, public)
    }

    fn downloads(p: &Pluto) -> usize {
        std::fs::read_dir(p.dir.path().join("updates")).map_or(0, |d| d.count())
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn without_a_real_key_nothing_is_ever_asked() {
        let server = Server::new();
        let (keys, _) = keys();
        server.announce("0.9.0", &sign(&keys, PACKAGE, "0.9.0"));
        for placeholder in ["", "PASTE_YOUR_PUBLIC_KEY_HERE"] {
            let p = pluto(&server, placeholder);
            let app = p.app.handle();
            p.settings
                .set("updates.auto_download", json!(true))
                .await
                .unwrap();
            look_if_due(app, true).await;
            assert_eq!(check(app).await.phase, UpdatePhase::Off);
            assert_eq!(download(app).await.phase, UpdatePhase::Off);
            assert_eq!(install(app).await.phase, UpdatePhase::Off);
        }
        assert!(server.paths().is_empty());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_newer_version_is_shown_downloaded_when_asked_and_kept_for_the_restart() {
        let server = Server::new();
        let (keys, public) = keys();
        server.announce("0.8.1", &sign(&keys, PACKAGE, "0.8.1"));
        let p = pluto(&server, &public);
        let app = p.app.handle();

        let status = check(app).await;
        assert_eq!(status.phase, UpdatePhase::Available);
        assert_eq!(status.version.as_deref(), Some("0.8.1"));
        assert_eq!(status.notes.as_deref(), Some("Faster.\nCalmer."));
        assert_eq!(status.checked_at, Some(T0));
        assert_eq!(server.paths(), ["/latest.json"], "nothing downloaded yet");

        assert_eq!(download(app).await.phase, UpdatePhase::Ready);
        assert_eq!(downloads(&p), 1);
        // A later look doesn't download it again.
        assert_eq!(check(app).await.phase, UpdatePhase::Ready);
        assert_eq!(server.paths(), ["/latest.json", "/package", "/latest.json"]);
        // GitHub is told nothing about this computer, not even which version it runs.
        let asked = server.asked.lock().unwrap().join("\n").to_lowercase();
        assert!(!asked.contains("0.8.0") && !asked.contains("cookie"));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_changed_or_wrongly_signed_file_is_thrown_away() {
        let (ours, public) = keys();
        let (theirs, _) = keys();
        for (signature, package) in [
            (sign(&ours, PACKAGE, "0.8.1"), b"something else".to_vec()),
            (sign(&theirs, PACKAGE, "0.8.1"), PACKAGE.to_vec()),
            // Really Pluto's, but an old version passed off as the new one.
            (sign(&ours, PACKAGE, "0.5.0"), PACKAGE.to_vec()),
            ("not a signature".to_owned(), PACKAGE.to_vec()),
        ] {
            let server = Server::new();
            server.announce("0.8.1", &signature);
            *server.package.lock().unwrap() = package;
            let p = pluto(&server, &public);
            check(p.app.handle()).await;
            let status = download(p.app.handle()).await;
            assert_eq!(status.phase, UpdatePhase::Available);
            assert!(status.error.unwrap().contains("isn't signed"));
            assert_eq!(downloads(&p), 0);
        }
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_file_changed_on_disk_is_not_installed() {
        let server = Server::new();
        let (keys, public) = keys();
        server.announce("0.8.1", &sign(&keys, PACKAGE, "0.8.1"));
        let p = pluto(&server, &public);
        let app = p.app.handle();
        check(app).await;
        download(app).await;
        let file = p.dir.path().join("updates/pluto-0.8.1.package");
        std::fs::write(&file, b"swapped").unwrap();
        let status = install(app).await;
        assert_eq!(status.phase, UpdatePhase::Available);
        assert!(status.error.unwrap().contains("isn't signed"));
        assert!(!file.exists());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn the_same_or_an_older_version_is_not_an_update() {
        let server = Server::new();
        let (keys, public) = keys();
        let p = pluto(&server, &public);
        for version in ["0.8.0", "0.7.4"] {
            server.announce(version, &sign(&keys, PACKAGE, version));
            let status = check(p.app.handle()).await;
            assert_eq!(status.phase, UpdatePhase::Idle, "{version}");
            assert_eq!(status.version, None);
        }
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_failed_look_is_quiet_and_keeps_what_was_known() {
        let server = Server::new(); // answers 404 until something is announced
        let (keys, public) = keys();
        let p = pluto(&server, &public);
        let status = check(p.app.handle()).await;
        assert_eq!((status.phase, status.checked_at), (UpdatePhase::Idle, None));
        assert!(status.error.is_some());

        server.announce("0.8.1", &sign(&keys, PACKAGE, "0.8.1"));
        check(p.app.handle()).await;
        server.latest.lock().unwrap().clear();
        let status = check(p.app.handle()).await;
        assert_eq!(status.phase, UpdatePhase::Available);
        assert_eq!(status.version.as_deref(), Some("0.8.1"));
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn it_asks_by_itself_once_a_day_and_never_when_switched_off() {
        let server = Server::new();
        let (keys, public) = keys();
        server.announce("0.8.0", &sign(&keys, PACKAGE, "0.8.0"));
        let p = pluto(&server, &public);
        let app = p.app.handle();
        for hour in 0..24 {
            look_if_due(app, hour == 0).await;
            p.clock.advance_ms(60 * 60 * 1000);
        }
        assert_eq!(server.paths().len(), 1);
        look_if_due(app, false).await;
        assert_eq!(server.paths().len(), 2, "a day later");

        p.settings.set("updates.check", json!(false)).await.unwrap();
        p.clock.advance_ms(3 * updates::EVERY_MS);
        look_if_due(app, true).await;
        assert_eq!(server.paths().len(), 2);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn it_downloads_by_itself_only_when_that_is_switched_on() {
        let server = Server::new();
        let (keys, public) = keys();
        server.announce("0.8.1", &sign(&keys, PACKAGE, "0.8.1"));
        let p = pluto(&server, &public);
        p.settings
            .set("updates.auto_download", json!(true))
            .await
            .unwrap();
        assert_eq!(check(p.app.handle()).await.phase, UpdatePhase::Ready);
        assert_eq!(phase_of_build(true, &public), UpdatePhase::Store);
        assert_eq!(phase_of_build(false, &public), UpdatePhase::Idle);
    }

    #[test]
    fn downloads_that_are_no_longer_needed_are_removed() {
        let dir = tempfile::tempdir().unwrap();
        for name in [
            "pluto-0.7.4.package",
            "pluto-0.8.0.package",
            "pluto-0.8.1.package",
            "pluto-0.8.1.half",
        ] {
            std::fs::write(dir.path().join(name), b"x").unwrap();
        }
        clear_old(dir.path(), "0.8.0");
        let left: Vec<_> = std::fs::read_dir(dir.path())
            .unwrap()
            .map(|f| f.unwrap().file_name())
            .collect();
        assert_eq!(left, ["pluto-0.8.1.package"]);
    }
}
