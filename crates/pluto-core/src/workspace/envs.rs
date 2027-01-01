//! A project's `.env` files on disk (FR-118 and the vault's "write a .env"): reading names,
//! adding names to `.env.example`, and writing values into `.env` after showing exactly what
//! will change.

use std::fs;
use std::io::{self, Write};
use std::path::Path;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use zeroize::Zeroizing;

use super::envfile::{self, parse, quote};
use super::files::read_small;
use super::tools::{run_program, Finder};
use crate::error::{AppError, Result};

pub const ENV: &str = ".env";
/// Other tools' names for the same thing; Pluto writes the first.
pub const EXAMPLES: [&str; 4] = [
    ".env.example",
    ".env.sample",
    ".env.template",
    "env.example",
];
/// Beside `.env` while it is written. Removed again whatever happens; one left by a crash is
/// removed the next time anything here runs.
const TEMP: &str = ".env.pluto-new";
const GIT_LIMIT: Duration = Duration::from_secs(10);

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct EnvName {
    pub name: String,
    pub has_value: bool,
}
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct EnvFile {
    pub file: String,
    pub names: Vec<EnvName>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum GitState {
    /// Git ignores it: it won't be committed by accident.
    Ignored,
    NotIgnored,
    /// Git already has a version of it: the values would show in the next commit.
    Tracked,
    NoRepo,
    /// There is a repository, but Git couldn't be asked.
    Unknown,
}

/// What writing `.env` would do. Names only.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct EnvPlan {
    pub path: String,
    pub exists: bool,
    pub git: GitState,
    pub adds: Vec<String>,
    /// In the file with another value: these are the ones that get replaced.
    pub changes: Vec<String>,
    pub same: Vec<String>,
    /// Without a value in the vault: left as they are in the file.
    pub missing: Vec<String>,
    /// In the file and not in this project's list: left as they are.
    pub others: Vec<String>,
    /// Written correctly, but some tools read them differently.
    pub unusual: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct ExamplePlan {
    pub path: String,
    pub exists: bool,
    pub adds: Vec<String>,
}

pub type Values = Vec<(String, Zeroizing<String>)>;

fn folder_gone() -> AppError {
    AppError::not_found("This project's folder is not there. Link it again.")
}

/// The text of an env file, `""` if there is none. A link, a folder or a huge file is refused:
/// writing through a link would change (or create) a file somewhere else.
fn existing(folder: &Path, name: &str) -> Result<(bool, Zeroizing<String>)> {
    if !folder.is_dir() {
        return Err(folder_gone());
    }
    match fs::symlink_metadata(folder.join(name)) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok((false, Zeroizing::default())),
        Err(e) => Err(e.into()),
        Ok(_) => read_small(folder, name)
            .map(|t| (true, Zeroizing::new(t)))
            .ok_or_else(|| {
                AppError::conflict(format!(
                    "Pluto leaves this {name} alone: it is a link to another place, too big, or not text."
                ))
            }),
    }
}

/// The names in the project's env files, `.env` first. Values never leave this function.
pub fn scan(folder: &Path) -> Vec<EnvFile> {
    let _ = fs::remove_file(folder.join(TEMP));
    std::iter::once(ENV)
        .chain(EXAMPLES)
        .filter_map(|file| {
            let text = Zeroizing::new(read_small(folder, file)?);
            let mut names: Vec<EnvName> = Vec::new();
            for e in parse(&text) {
                let has_value = !e.value.is_empty();
                match names.iter_mut().find(|n| n.name == e.name) {
                    Some(n) => n.has_value = has_value,
                    None => names.push(EnvName {
                        name: e.name,
                        has_value,
                    }),
                }
            }
            names.truncate(super::credentials::NAMES_MAX);
            Some(EnvFile {
                file: file.into(),
                names,
            })
        })
        .collect()
}

/// The values `.env` has for these names, to put in the vault. The last one wins, as in a shell.
pub fn values_in(folder: &Path, names: &[String]) -> Result<Values> {
    let (_, text) = existing(folder, ENV)?;
    let mut found: Values = Vec::new();
    for e in parse(&text) {
        if names.contains(&e.name) {
            found.retain(|(n, _)| *n != e.name);
            if !e.value.is_empty() {
                found.push((e.name, e.value));
            }
        }
    }
    Ok(found)
}

pub fn example_plan(folder: &Path, names: &[String]) -> Result<ExamplePlan> {
    let (exists, text) = existing(folder, EXAMPLES[0])?;
    let there = parse(&text);
    Ok(ExamplePlan {
        path: folder.join(EXAMPLES[0]).display().to_string(),
        exists,
        adds: names
            .iter()
            .filter(|n| !there.iter().any(|e| e.name == **n))
            .cloned()
            .collect(),
    })
}

/// Add the missing names to `.env.example`, without values. Nothing in it is changed or removed.
pub fn write_example(folder: &Path, names: &[String]) -> Result<ExamplePlan> {
    let plan = example_plan(folder, names)?;
    if !plan.adds.is_empty() {
        let (_, text) = existing(folder, EXAMPLES[0])?;
        let new = envfile::with_names(&text, names);
        replace(folder, EXAMPLES[0], new.as_bytes(), &|_| Ok(()))?;
    }
    Ok(plan)
}

/// `missing`: names of the project the vault has no value for.
pub fn plan(
    folder: &Path,
    values: &Values,
    missing: Vec<String>,
    git: GitState,
) -> Result<EnvPlan> {
    let (exists, text) = existing(folder, ENV)?;
    let there = parse(&text);
    let mut plan = EnvPlan {
        path: folder.join(ENV).display().to_string(),
        exists,
        git,
        adds: vec![],
        changes: vec![],
        same: vec![],
        others: vec![],
        unusual: vec![],
        missing,
    };
    for (name, value) in values {
        let now: Vec<_> = there.iter().filter(|e| e.name == *name).collect();
        let list = if now.is_empty() {
            &mut plan.adds
        } else if now.iter().all(|e| *e.value == **value) {
            &mut plan.same
        } else {
            &mut plan.changes
        };
        list.push(name.clone());
        if quote(value)?.unusual {
            plan.unusual.push(name.clone());
        }
    }
    for e in there {
        let ours = values.iter().any(|(n, _)| *n == e.name) || plan.missing.contains(&e.name);
        if !ours && !plan.others.contains(&e.name) {
            plan.others.push(e.name);
        }
    }
    Ok(plan)
}

/// Write the values into `.env`. `shown` is the plan the person agreed to: if the file, the
/// values or Git say something else by now, nothing is written. `sure`: they were told that Git
/// may pick the file up and still want it. `only_me` makes a new, empty file readable by this
/// user only (on Unix it already is).
pub fn write(
    folder: &Path,
    values: &Values,
    shown: &EnvPlan,
    git: GitState,
    sure: bool,
    only_me: &dyn Fn(&Path) -> io::Result<()>,
) -> Result<()> {
    if plan(folder, values, shown.missing.clone(), git)? != *shown {
        return Err(AppError::conflict(
            "Something changed since you looked. Check the list and try again.",
        ));
    }
    if !sure && !matches!(git, GitState::Ignored | GitState::NoRepo) {
        return Err(AppError::conflict(
            "Git may pick this file up. Confirm that you want it anyway.",
        ));
    }
    let (_, text) = existing(folder, ENV)?;
    let new = envfile::with_values(&text, values)?;
    replace(folder, ENV, new.as_bytes(), only_me)
}

/// Swap in a new version of `folder/name`, private to this user, whole or not at all.
fn replace(
    folder: &Path,
    name: &str,
    bytes: &[u8],
    only_me: &dyn Fn(&Path) -> io::Result<()>,
) -> Result<()> {
    let temp = folder.join(TEMP);
    let _ = fs::remove_file(&temp);
    let mut options = fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    if name == ENV {
        std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    }
    let write = || {
        let mut file = options.open(&temp)?;
        only_me(&temp)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&temp, folder.join(name))
    };
    write().map_err(|_| {
        let _ = fs::remove_file(&temp);
        AppError::io(format!(
            "Pluto could not write {name}. Nothing was changed. Check that the folder can be written to."
        ))
    })
}

/// Asks Git about `.env` in this folder. Git is started like any other program here: no shell,
/// a time limit, and with the settings that could start other programs switched off.
pub fn git_state(folder: &Path, finder: &Finder) -> GitState {
    if !folder.ancestors().any(|d| d.join(".git").exists()) {
        return GitState::NoRepo;
    }
    let Some(git) = finder.program("git") else {
        return GitState::Unknown;
    };
    git_with(&git, folder)
}

fn git_with(git: &Path, folder: &Path) -> GitState {
    let ask = |args: &[&str]| {
        let mut all = vec![
            "-c",
            "core.fsmonitor=false",
            "-c",
            "core.hooksPath=/dev/null",
        ];
        all.push("--no-optional-locks");
        all.extend(args);
        run_program(git, &all, folder, None, GIT_LIMIT).and_then(|o| o.code)
    };
    match ask(&["ls-files", "--error-unmatch", "--", ENV]) {
        Some(0) => GitState::Tracked,
        Some(1) => match ask(&["check-ignore", "-q", "--", ENV]) {
            Some(0) => GitState::Ignored,
            Some(1) => GitState::NotIgnored,
            _ => GitState::Unknown,
        },
        _ => GitState::Unknown,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(files: &[(&str, &str)]) -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        for (name, text) in files {
            fs::write(dir.path().join(name), text).unwrap();
        }
        dir
    }
    fn values(list: &[(&str, &str)]) -> Values {
        list.iter()
            .map(|(n, v)| ((*n).to_owned(), Zeroizing::new((*v).to_owned())))
            .collect()
    }
    fn names(list: &[&str]) -> Vec<String> {
        list.iter().map(|n| (*n).to_owned()).collect()
    }
    fn text(dir: &tempfile::TempDir, name: &str) -> String {
        fs::read_to_string(dir.path().join(name)).unwrap()
    }

    #[test]
    fn a_scan_gives_names_and_whether_they_have_a_value_never_the_value() {
        let dir = folder(&[
            (".env", "A=hunter2\nB=\nA=hunter3\n"),
            (".env.example", "A=\nC=\n"),
            (TEMP, "left by a crash"),
        ]);
        let found = scan(dir.path());
        assert_eq!(
            found.iter().map(|f| f.file.as_str()).collect::<Vec<_>>(),
            [".env", ".env.example"]
        );
        assert_eq!(
            found[0].names[0],
            EnvName {
                name: "A".into(),
                has_value: true
            }
        );
        assert_eq!(found[0].names.len(), 2);
        assert!(!format!("{found:?}").contains("hunter"));
        assert!(!dir.path().join(TEMP).exists());
        let got = values_in(dir.path(), &names(&["A", "B", "C"])).unwrap();
        assert_eq!(got, values(&[("A", "hunter3")]));
        assert!(scan(&dir.path().join("nowhere")).is_empty());
        assert!(values_in(&dir.path().join("nowhere"), &[]).is_err());
    }

    #[test]
    fn the_example_file_gets_names_only_and_only_the_missing_ones() {
        let dir = folder(&[(".env.example", "# Ask Sam\nA=your key here")]);
        let plan = write_example(dir.path(), &names(&["A", "B"])).unwrap();
        assert_eq!((plan.exists, plan.adds), (true, names(&["B"])));
        assert_eq!(
            text(&dir, ".env.example"),
            "# Ask Sam\nA=your key here\nB=\n"
        );
        assert!(write_example(dir.path(), &names(&["A", "B"]))
            .unwrap()
            .adds
            .is_empty());
        let dir = folder(&[]);
        assert!(!example_plan(dir.path(), &names(&["A"])).unwrap().exists);
        assert!(
            !dir.path().join(".env.example").exists(),
            "looking writes nothing"
        );
    }

    #[test]
    fn writing_says_what_changes_and_does_only_that() {
        let dir = folder(&[(".env", "# mine\nOTHER=1\nOLD='x y'\nSAME=s\nEMPTY=\n")]);
        let v = values(&[("OLD", "new value"), ("SAME", "s"), ("NEW", "it's $5")]);
        let p = plan(dir.path(), &v, names(&["EMPTY"]), GitState::Ignored).unwrap();
        assert!(p.exists && p.path.ends_with(".env"));
        assert_eq!(p.adds, ["NEW"]);
        assert_eq!(p.changes, ["OLD"]);
        assert_eq!(p.same, ["SAME"]);
        assert_eq!(p.missing, ["EMPTY"]);
        assert_eq!(p.others, ["OTHER"]);
        assert_eq!(p.unusual, ["NEW"]);
        assert!(!format!("{p:?}").contains("new value"));

        // What was agreed to is no longer true: nothing is written.
        let other = values(&[("OLD", "s"), ("SAME", "s2"), ("NEW", "it's $5")]);
        for (v, git) in [(&other, GitState::Ignored), (&v, GitState::Tracked)] {
            let err = write(dir.path(), v, &p, git, true, &|_| Ok(())).unwrap_err();
            assert!(err.message.contains("changed since"));
        }
        write(dir.path(), &v, &p, GitState::Ignored, false, &|_| Ok(())).unwrap();
        assert_eq!(
            text(&dir, ".env"),
            "# mine\nOTHER=1\nOLD='new value'\nSAME=s\nEMPTY=\nNEW=\"it's \\$5\"\n"
        );
        assert_eq!(
            fs::read_dir(dir.path()).unwrap().count(),
            1,
            "no copy left behind"
        );
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = fs::metadata(dir.path().join(ENV))
                .unwrap()
                .permissions()
                .mode();
            assert_eq!(mode & 0o777, 0o600);
        }
    }

    #[test]
    fn a_file_git_may_pick_up_needs_a_yes_and_a_failure_changes_nothing() {
        let v = values(&[("A", "new")]);
        for git in [GitState::Tracked, GitState::NotIgnored, GitState::Unknown] {
            let dir = folder(&[(".env", "A=old\n")]);
            let p = plan(dir.path(), &v, vec![], git).unwrap();
            assert!(write(dir.path(), &v, &p, git, false, &|_| Ok(())).is_err());
            assert_eq!(text(&dir, ".env"), "A=old\n");
            let fails = |_: &Path| Err(io::Error::other("no"));
            assert!(write(dir.path(), &v, &p, git, true, &fails).is_err());
            assert_eq!(text(&dir, ".env"), "A=old\n");
            assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
            write(dir.path(), &v, &p, git, true, &|_| Ok(())).unwrap();
            assert_eq!(text(&dir, ".env"), "A=new\n");
        }
    }

    #[cfg(unix)]
    #[test]
    fn a_link_is_not_read_or_written_through() {
        let outside = tempfile::NamedTempFile::new().unwrap();
        fs::write(outside.path(), "A=outside\n").unwrap();
        for target in [
            outside.path().to_owned(),
            std::path::PathBuf::from("/nowhere/at/all"),
        ] {
            let dir = folder(&[]);
            for name in [ENV, EXAMPLES[0]] {
                std::os::unix::fs::symlink(&target, dir.path().join(name)).unwrap();
            }
            assert!(scan(dir.path()).is_empty());
            let v = values(&[("A", "x")]);
            assert!(plan(dir.path(), &v, vec![], GitState::NoRepo).is_err());
            assert!(write_example(dir.path(), &names(&["B"])).is_err());
            assert!(values_in(dir.path(), &names(&["A"])).is_err());
        }
        assert_eq!(fs::read_to_string(outside.path()).unwrap(), "A=outside\n");
    }

    #[cfg(unix)]
    #[test]
    fn git_says_whether_it_tracks_or_ignores_the_file_and_the_project_cannot_run_anything() {
        use super::super::tools::{search_dirs, Direct};
        let path = std::env::var("PATH").unwrap();
        let dirs = search_dirs(Some(&path), None, &[]);
        let dir = folder(&[]);
        let finder = Finder::in_dirs(dirs, dir.path(), &Direct);
        let state = || git_state(dir.path(), &finder);
        assert_eq!(state(), GitState::NoRepo);
        let git = |args: &[&str]| {
            assert!(std::process::Command::new("git")
                .args(args)
                .current_dir(dir.path())
                .output()
                .unwrap()
                .status
                .success());
        };
        git(&["init", "-q"]);
        // A hostile project: Git would start this program to look at the files.
        let ran = dir.path().join("ran");
        git(&[
            "config",
            "core.fsmonitor",
            &format!("touch {}; false", ran.display()),
        ]);
        assert_eq!(state(), GitState::NotIgnored);
        fs::write(dir.path().join(".gitignore"), ".env\n").unwrap();
        assert_eq!(state(), GitState::Ignored);
        assert_eq!(
            git_state(&dir.path().join("sub"), &finder),
            GitState::Unknown,
            "no such folder"
        );
        assert!(!ran.exists());
        fs::write(dir.path().join(ENV), "A=1").unwrap();
        git(&["-c", "core.fsmonitor=false", "add", "-f", ENV]);
        let _ = fs::remove_file(&ran);
        assert_eq!(state(), GitState::Tracked);
        assert!(!ran.exists());
        let none = Finder::in_dirs(vec![], dir.path(), &Direct);
        assert_eq!(git_state(dir.path(), &none), GitState::Unknown);
    }
}
