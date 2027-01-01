//! The developer workspace of a project (P5e): the setup checklist and required software (FR-14),
//! the names of its environment variables (FR-118), and which credentials exist and when to change
//! them (FR-13, FR-119). Their values are in [`crate::vault`], never here.
//!
//! A project is only a name (`projects.spaces`), so every row here holds that name;
//! [`rename_project`] and [`forget_project`] keep them in step with the Projects page.

pub mod credentials;
pub mod envfile;
pub mod envs;
pub mod files;
pub mod range;
pub mod setup;
pub mod suggest;
pub mod tools;

use rusqlite::params;

use crate::db::Database;
use crate::error::{AppError, Result};

pub const PROJECT_MAX: usize = 100;

pub(crate) fn clean_project(name: &str) -> Result<String> {
    let name = name.trim();
    if name.is_empty() || name.chars().count() > PROJECT_MAX {
        return Err(AppError::validation("project", "Pick a project."));
    }
    Ok(name.to_owned())
}

/// Whether text has characters that hide or change what is shown: control characters, and the
/// Unicode marks that reverse or hide text (used to make a command look like another one).
pub(crate) fn has_hidden(text: &str) -> bool {
    text.chars().any(|c| {
        c.is_control()
            || matches!(c, '\u{200B}'..='\u{200F}' | '\u{202A}'..='\u{202E}' | '\u{2060}'..='\u{2069}' | '\u{FEFF}')
    })
}

/// A renamed project keeps its checklist, software and credentials. Refused, with nothing
/// changed, if the new name already has some of its own (left by a project removed earlier).
pub async fn rename_project(db: &Database, from: &str, to: &str) -> Result<()> {
    let (from, to) = (clean_project(from)?, clean_project(to)?);
    if from == to {
        return Ok(());
    }
    db.write(move |tx| {
        let clash: Option<String> = {
            let mut stmt = tx.prepare(
                "SELECT a.name FROM credentials a JOIN credentials b ON a.name = b.name
                  WHERE a.project = ?1 AND b.project = ?2 LIMIT 1",
            )?;
            let mut rows = stmt.query(params![from, to])?;
            rows.next()?.map(|r| r.get(0)).transpose()?
        };
        if let Some(name) = clash {
            return Err(AppError::conflict(format!(
                "“{to}” already has a credential called {name}. Rename or delete one of them in the vault first."
            )));
        }
        tx.execute(
            "UPDATE credentials SET project = ?2 WHERE project = ?1",
            params![from, to],
        )?;
        tx.execute(
            "UPDATE setup_steps SET project = ?2 WHERE project = ?1",
            params![from, to],
        )?;
        tx.execute(
            "UPDATE OR REPLACE setup_tools SET project = ?2 WHERE project = ?1",
            params![from, to],
        )?;
        Ok(((), vec![]))
    })
    .await
}

/// A project was removed: its checklist and software list go. Its credentials stay in the vault's
/// list (still under its name), because throwing away passwords must be a choice of its own.
pub async fn forget_project(db: &Database, project: &str) -> Result<()> {
    let project = clean_project(project)?;
    db.write(move |tx| {
        tx.execute("DELETE FROM setup_steps WHERE project = ?1", [&project])?;
        tx.execute("DELETE FROM setup_tools WHERE project = ?1", [&project])?;
        Ok(((), vec![]))
    })
    .await
}
