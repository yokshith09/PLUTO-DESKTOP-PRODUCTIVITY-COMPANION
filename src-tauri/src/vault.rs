//! The vault's commands and when it locks (FR-13, FR-118, FR-119). Thin: the rules are in
//! `pluto_core::vault` and `pluto_core::workspace`. Every command here is for the dashboard
//! window only (`window_policy.rs`), and the ones that let a value out also need that window to
//! be on screen.

use std::sync::Arc;
use std::time::Duration;

use pluto_core::clock::Clock;
use pluto_core::error::{AppError, Result};
use pluto_core::settings_service::SettingsService;
use pluto_core::vault::clip::ClipGuard;
use pluto_core::vault::{Secret, Vault, VaultStatus, ERASE_WORD};
use pluto_core::workspace::credentials::{self, Credential, CredentialInput};
use pluto_core::workspace::envs::{self, EnvFile, EnvPlan, ExamplePlan, GitState, Values};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use zeroize::Zeroizing;

use crate::ipc::AppPaths;
use crate::workspace::{blocking, finder, folders};
use crate::Core;

pub const LOCK_PREF: &str = "vault.lock_minutes";
const EVERY: Duration = Duration::from_secs(1);
/// A gap this long between two looks means the computer slept in between.
const SLEPT_MS: i64 = 20_000;

pub struct VaultHome {
    pub vault: Vault,
    clip: ClipGuard,
}
pub type Home = Arc<VaultHome>;

impl VaultHome {
    pub fn new(data_dir: &std::path::Path, clock: Arc<dyn Clock>) -> Home {
        Arc::new(Self {
            vault: Vault::new(data_dir, crate::vault_os::key_store(), clock.clone()),
            clip: ClipGuard::new(crate::vault_os::clipboard(), clock),
        })
    }

    /// Wipe the key and take a copied value off the clipboard. `true`: it was open.
    pub fn lock(&self) -> bool {
        let was_open = self.vault.lock();
        self.clip.clear_now();
        was_open
    }
}

/// Lock, and tell the page so it drops what it shows.
fn lock(app: &AppHandle, home: &VaultHome) {
    if home.lock() {
        say_locked(app);
    }
}
fn say_locked(app: &AppHandle) {
    let _ = app.emit_to("main", "pluto://command", "vault-locked");
}

/// Looks once a second: the time limit, the clipboard's half minute, sleep and a locked screen.
/// With the vault locked and nothing copied, a look is two memory reads.
pub fn start(app: AppHandle, home: Home, clock: Arc<dyn Clock>) {
    {
        let (app, home) = (app.clone(), home.clone());
        crate::vault_os::before_sleep(move || lock(&app, &home));
    }
    tauri::async_runtime::spawn(pluto_core::supervise::supervise("vault", move || {
        let app = app.clone();
        let home = home.clone();
        let clock = Arc::clone(&clock);
        async move {
            let mut last = clock.now_ms();
            loop {
                tokio::time::sleep(EVERY).await;
                let now = clock.now_ms();
                let slept = now - last > SLEPT_MS;
                last = now;
                let (app, home) = (app.clone(), home.clone());
                let _ = blocking(move || look(&app, &home, slept)).await;
            }
        }
    }));
}

fn look(app: &AppHandle, home: &VaultHome, slept: bool) {
    home.clip.tick();
    if home.vault.lock_if_idle() {
        home.clip.clear_now();
        say_locked(app);
    } else if home.vault.is_open() && (slept || crate::vault_os::screen_locked()) {
        lock(app, home);
    }
}

/// A value leaves only while its window is on screen: a hidden page has no reason to ask.
fn on_screen(app: &AppHandle) -> Result<()> {
    let seen = app
        .get_webview_window("main")
        .is_some_and(|w| w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false));
    seen.then_some(())
        .ok_or_else(|| AppError::conflict("Open Pluto's window first."))
}

fn some(value: Option<Secret>) -> Option<Secret> {
    value.filter(|v| !v.expose().is_empty())
}

async fn status(home: &Home, core: &Core, settings: &SettingsService) -> Result<VaultStatus> {
    let minutes = settings.get_pref(LOCK_PREF).await?.and_then(|v| v.as_i64());
    home.vault.set_lock_minutes(minutes);
    let expected = credentials::any_stored(&core.db).await?;
    let home = home.clone();
    blocking(move || home.vault.status(expected)).await?
}

#[tauri::command]
pub async fn vault_status(
    home: State<'_, Home>,
    core: State<'_, Core>,
    settings: State<'_, Arc<SettingsService>>,
) -> Result<VaultStatus> {
    status(&home, &core, &settings).await
}

/// How long without use until it locks: 5, 15, 30 or 60 minutes.
#[tauri::command]
pub async fn vault_lock_minutes(
    minutes: i64,
    home: State<'_, Home>,
    core: State<'_, Core>,
    settings: State<'_, Arc<SettingsService>>,
) -> Result<VaultStatus> {
    settings.set_pref(LOCK_PREF, minutes.into()).await?;
    status(&home, &core, &settings).await
}

#[tauri::command]
pub async fn vault_create(
    password: Option<Secret>,
    home: State<'_, Home>,
    core: State<'_, Core>,
) -> Result<()> {
    let expected = credentials::any_stored(&core.db).await?;
    let home = home.inner().clone();
    blocking(move || home.vault.create(some(password).as_ref(), expected)).await?
}

#[tauri::command]
pub async fn vault_unlock(password: Option<Secret>, home: State<'_, Home>) -> Result<()> {
    let home = home.inner().clone();
    blocking(move || home.vault.unlock(some(password).as_ref())).await?
}

#[tauri::command]
pub async fn vault_lock(app: AppHandle, home: State<'_, Home>) -> Result<()> {
    let home = home.inner().clone();
    blocking(move || lock(&app, &home)).await
}

/// Set, change or remove the vault password. `new` empty or missing: remove it.
#[tauri::command]
pub async fn vault_password(
    current: Option<Secret>,
    new: Option<Secret>,
    home: State<'_, Home>,
) -> Result<()> {
    let home = home.inner().clone();
    blocking(move || {
        home.vault
            .set_password(some(current).as_ref(), some(new).as_ref())
    })
    .await?
}

/// Put the previous copy back when the vault file is gone or damaged.
#[tauri::command]
pub async fn vault_restore(home: State<'_, Home>) -> Result<()> {
    let home = home.inner().clone();
    blocking(move || home.vault.restore_backup()).await?
}

/// Throw the vault away. The names stay, without values.
#[tauri::command]
pub async fn vault_erase(
    confirm: String,
    home: State<'_, Home>,
    core: State<'_, Core>,
) -> Result<()> {
    if confirm != ERASE_WORD {
        return Err(AppError::validation(
            "confirm",
            format!("Type {ERASE_WORD} to confirm."),
        ));
    }
    destroy(&home).await?;
    credentials::forget_values(&core.db).await
}

/// The files, the copies, the key and what is on the clipboard.
pub async fn destroy(home: &Home) -> Result<()> {
    let home = home.clone();
    blocking(move || {
        home.clip.clear_now();
        home.vault.destroy()
    })
    .await?
}

/// "Show": the only command that gives the page a value.
#[tauri::command]
pub async fn vault_reveal(id: String, app: AppHandle, home: State<'_, Home>) -> Result<String> {
    on_screen(&app)?;
    Ok(value(&home, id).await?.expose().to_owned())
}

/// "Copy": straight from the vault to the clipboard; the page never sees it.
#[tauri::command]
pub async fn vault_copy(id: String, app: AppHandle, home: State<'_, Home>) -> Result<()> {
    on_screen(&app)?;
    let value = value(&home, id).await?;
    let home = home.inner().clone();
    blocking(move || home.clip.copy(value)).await?
}

async fn value(home: &Home, id: String) -> Result<Secret> {
    let home = home.clone();
    blocking(move || home.vault.get(&id))
        .await??
        .ok_or_else(|| AppError::not_found("There is no value stored for this one."))
}

async fn all(home: &Home, core: &Core) -> Result<Vec<Credential>> {
    let home = home.clone();
    let stored = blocking(move || home.vault.stored()).await?;
    credentials::list(&core.db, &*core.clock, stored).await
}

#[tauri::command]
pub async fn credential_list(
    home: State<'_, Home>,
    core: State<'_, Core>,
) -> Result<Vec<Credential>> {
    all(&home, &core).await
}

fn need_open(home: &VaultHome) -> Result<()> {
    if home.vault.is_open() {
        return Ok(());
    }
    Err(AppError::conflict("The vault is locked. Unlock it first."))
}

/// Add or change a credential; with a `value`, store that too. The name is saved first, so a
/// value is never in the vault under an id nobody knows.
#[tauri::command]
pub async fn credential_save(
    input: CredentialInput,
    value: Option<Secret>,
    home: State<'_, Home>,
    core: State<'_, Core>,
) -> Result<String> {
    let value = some(value);
    if value.is_some() {
        need_open(&home)?;
    }
    let before = match &input.id {
        Some(id) => all(&home, &core).await?.into_iter().find(|c| c.id == *id),
        None => None,
    };
    let picked = input.rotate_by.clone().filter(|d| !d.is_empty());
    let new_date = before.is_none_or(|c| c.rotate_by != picked);
    let id = credentials::save(&core.db, &*core.clock, input).await?;
    if let Some(value) = value {
        put(&home, vec![(id.clone(), value)]).await?;
        credentials::changed(&core.db, &*core.clock, vec![id.clone()], new_date).await?;
    }
    Ok(id)
}

async fn put(home: &Home, values: Vec<(String, Secret)>) -> Result<()> {
    let home = home.clone();
    blocking(move || home.vault.put(&values)).await?
}

/// Its value goes first: with the vault locked, nothing is deleted.
#[tauri::command]
pub async fn credential_delete(
    id: String,
    home: State<'_, Home>,
    core: State<'_, Core>,
) -> Result<()> {
    {
        let (home, id) = (home.inner().clone(), id.clone());
        blocking(move || {
            if home.vault.stored().contains(&id) {
                home.vault.remove(&id)
            } else {
                Ok(())
            }
        })
        .await??;
    }
    credentials::delete(&core.db, &*core.clock, &id).await
}

// ---- .env files (FR-118) -------------------------------------------------------------------

/// The project's linked folder.
async fn folder_of(settings: &SettingsService, project: &str) -> Result<std::path::PathBuf> {
    folders(settings, project)
        .await?
        .0
        .ok_or_else(|| AppError::not_found("Link this project's folder first."))
}

/// The names in the project's env files. `None`: no folder linked.
#[tauri::command]
pub async fn env_scan(
    project: String,
    settings: State<'_, Arc<SettingsService>>,
) -> Result<Option<Vec<EnvFile>>> {
    let Some(folder) = folders(&settings, &project).await?.0 else {
        return Ok(None);
    };
    blocking(move || folder.is_dir().then(|| envs::scan(&folder))).await
}

/// What an import did.
#[derive(Debug, Serialize)]
pub struct Imported {
    /// Values put in the vault.
    stored: Vec<String>,
    /// Names that already had a value there: kept as it was.
    kept: Vec<String>,
}

/// Add names to the project; with `values`, also move what `.env` has for them into the vault.
/// A value already in the vault is never replaced by the file's.
#[tauri::command]
pub async fn env_import(
    project: String,
    names: Vec<String>,
    values: bool,
    home: State<'_, Home>,
    core: State<'_, Core>,
    settings: State<'_, Arc<SettingsService>>,
) -> Result<Imported> {
    if values {
        need_open(&home)?;
    }
    let ids = credentials::add_names(&core.db, &*core.clock, &project, names.clone()).await?;
    let mut done = Imported {
        stored: vec![],
        kept: vec![],
    };
    if !values {
        return Ok(done);
    }
    let folder = folder_of(&settings, &project).await?;
    let home = home.inner().clone();
    let (done, changed) = blocking(move || {
        let stored = home.vault.stored();
        let mut new = Vec::new();
        for (name, value) in envs::values_in(&folder, &names)? {
            let Some((id, _)) = ids.iter().find(|(_, n)| *n == name) else {
                continue;
            };
            if stored.contains(id) {
                done.kept.push(name);
            } else {
                new.push((id.clone(), Secret::from(value)));
                done.stored.push(name);
            }
        }
        if !new.is_empty() {
            home.vault.put(&new)?;
        }
        Ok::<_, AppError>((done, new.into_iter().map(|(id, _)| id).collect::<Vec<_>>()))
    })
    .await??;
    credentials::changed(&core.db, &*core.clock, changed, false).await?;
    Ok(done)
}

/// The project's variables: `(name, id, has a value)`.
async fn variables(home: &Home, core: &Core, project: &str) -> Result<Vec<(String, String, bool)>> {
    Ok(all(home, core)
        .await?
        .into_iter()
        .filter(|c| c.project == project && c.in_env)
        .map(|c| (c.name, c.id, c.stored))
        .collect())
}

/// What `.env.example` would gain; with `write`, do it. Names only, never a value.
#[tauri::command]
pub async fn env_example(
    project: String,
    write: bool,
    home: State<'_, Home>,
    core: State<'_, Core>,
    settings: State<'_, Arc<SettingsService>>,
) -> Result<ExamplePlan> {
    let folder = folder_of(&settings, &project).await?;
    let names: Vec<String> = variables(&home, &core, &project)
        .await?
        .into_iter()
        .map(|(name, ..)| name)
        .collect();
    blocking(move || {
        if write {
            envs::write_example(&folder, &names)
        } else {
            envs::example_plan(&folder, &names)
        }
    })
    .await?
}

/// Everything a `.env` write needs, worked out fresh each time.
struct Ready {
    folder: std::path::PathBuf,
    values: Values,
    missing: Vec<String>,
    git: GitState,
}

async fn ready(
    project: &str,
    home: &Home,
    core: &Core,
    settings: &SettingsService,
    paths: &AppPaths,
) -> Result<Ready> {
    let folder = folder_of(settings, project).await?;
    let avoid = folders(settings, project).await?.1;
    let variables = variables(home, core, project).await?;
    let (home, cwd) = (home.clone(), paths.data_dir.clone());
    blocking(move || {
        let (mut values, mut missing) = (Values::new(), Vec::new());
        for (name, id, stored) in variables {
            match if stored { home.vault.get(&id)? } else { None } {
                Some(value) => values.push((name, Zeroizing::new(value.expose().to_owned()))),
                None => missing.push(name),
            }
        }
        let git = envs::git_state(&folder, &finder(&cwd, &avoid));
        Ok(Ready {
            folder,
            values,
            missing,
            git,
        })
    })
    .await?
}

/// What writing `.env` would change: names only.
#[tauri::command]
pub async fn env_plan(
    project: String,
    home: State<'_, Home>,
    core: State<'_, Core>,
    settings: State<'_, Arc<SettingsService>>,
    paths: State<'_, AppPaths>,
) -> Result<EnvPlan> {
    let r = ready(&project, &home, &core, &settings, &paths).await?;
    blocking(move || envs::plan(&r.folder, &r.values, r.missing, r.git)).await?
}

/// Write `.env`, exactly as `shown` said. `sure`: the person was told Git may pick it up.
#[tauri::command]
pub async fn env_write(
    project: String,
    shown: EnvPlan,
    sure: bool,
    home: State<'_, Home>,
    core: State<'_, Core>,
    settings: State<'_, Arc<SettingsService>>,
    paths: State<'_, AppPaths>,
) -> Result<()> {
    let r = ready(&project, &home, &core, &settings, &paths).await?;
    if r.missing != shown.missing {
        return Err(AppError::conflict(
            "Something changed since you looked. Check the list and try again.",
        ));
    }
    blocking(move || {
        envs::write(
            &r.folder,
            &r.values,
            &shown,
            r.git,
            sure,
            &crate::pipe_acl::only_me,
        )
    })
    .await?
}
