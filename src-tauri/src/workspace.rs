//! The developer workspace (P5e): setup checklist and required software (FR-14). Thin: the rules
//! live in `pluto_core::workspace`. The page names a project; its folder is read from what the
//! person saved, never taken from the page.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use pluto_core::error::{AppError, Result};
use pluto_core::settings_service::SettingsService;
use pluto_core::spaces::{self, SPACES_PREF};
use pluto_core::workspace::setup::{self, ProjectSetup, SetupTool, StepInput};
use pluto_core::workspace::suggest::{self, Suggestions};
use pluto_core::workspace::tools::{self, Direct, Finder, ToolCheck, ToolChoice};
use tauri::State;

use crate::ipc::AppPaths;
use crate::Core;

/// The linked folder of a project, and every project's folder (programs in those are never run).
pub(crate) async fn folders(
    settings: &SettingsService,
    project: &str,
) -> Result<(Option<PathBuf>, Vec<PathBuf>)> {
    let stored = settings.get_pref(SPACES_PREF).await?;
    let all = spaces::parse(stored.as_ref());
    let own = all
        .iter()
        .find(|s| s.name == project)
        .and_then(|s| s.folder.clone());
    Ok((own, all.into_iter().filter_map(|s| s.folder).collect()))
}

pub(crate) async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> T + Send + 'static,
) -> Result<T> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|_| AppError::internal("That stopped unexpectedly. Try again."))
}

pub(crate) fn finder<'a>(cwd: &Path, avoid: &[PathBuf]) -> Finder<'a> {
    Finder::new(cwd, avoid, &Direct)
}

#[tauri::command]
pub async fn setup_get(project: String, core: State<'_, Core>) -> Result<ProjectSetup> {
    setup::get(&core.db, &project).await
}

#[tauri::command]
pub async fn setup_add(
    project: String,
    steps: Vec<StepInput>,
    tools: Vec<SetupTool>,
    core: State<'_, Core>,
) -> Result<ProjectSetup> {
    setup::add(&core.db, &*core.clock, &project, steps, tools).await
}

#[tauri::command]
pub async fn setup_step_update(id: String, step: StepInput, core: State<'_, Core>) -> Result<()> {
    setup::step_update(&core.db, &id, step).await
}

#[tauri::command]
pub async fn setup_step_done(id: String, done: bool, core: State<'_, Core>) -> Result<()> {
    setup::step_done(&core.db, &*core.clock, &id, done).await
}

#[tauri::command]
pub async fn setup_step_move(id: String, up: bool, core: State<'_, Core>) -> Result<()> {
    setup::step_move(&core.db, &id, up).await
}

#[tauri::command]
pub async fn setup_step_delete(id: String, core: State<'_, Core>) -> Result<()> {
    setup::step_delete(&core.db, &id).await
}

#[tauri::command]
pub async fn setup_tool_remove(project: String, tool: String, core: State<'_, Core>) -> Result<()> {
    setup::tool_remove(&core.db, &project, &tool).await
}

/// The programs Pluto can look for.
#[tauri::command]
pub fn setup_tool_choices() -> Vec<ToolChoice> {
    tools::choices()
}

/// Reads the project's linked folder for setup steps and software. `None`: no folder there.
#[tauri::command]
pub async fn setup_suggest(
    project: String,
    settings: State<'_, Arc<SettingsService>>,
) -> Result<Option<Suggestions>> {
    let Some(folder) = folders(&settings, &project).await?.0 else {
        return Ok(None);
    };
    blocking(move || folder.is_dir().then(|| suggest::suggest(&folder))).await
}

/// Looks for the project's programs on this PC and asks each its version.
#[tauri::command]
pub async fn setup_check(
    project: String,
    core: State<'_, Core>,
    settings: State<'_, Arc<SettingsService>>,
    paths: State<'_, AppPaths>,
) -> Result<Vec<ToolCheck>> {
    let wanted = setup::get(&core.db, &project).await?.tools;
    let avoid = folders(&settings, &project).await?.1;
    let cwd = paths.data_dir.clone();
    blocking(move || finder(&cwd, &avoid).check(&wanted)).await
}

/// The Projects page renamed a project: its setup and credentials follow.
#[tauri::command]
pub async fn setup_project_rename(from: String, to: String, core: State<'_, Core>) -> Result<()> {
    pluto_core::workspace::rename_project(&core.db, &from, &to).await
}

/// The Projects page removed a project: its setup goes, its credentials stay in the vault's list.
#[tauri::command]
pub async fn setup_project_forget(project: String, core: State<'_, Core>) -> Result<()> {
    pluto_core::workspace::forget_project(&core.db, &project).await
}
