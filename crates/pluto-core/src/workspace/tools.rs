//! Which programs are on this PC, and their versions (FR-14). Finding a version means running a
//! program, so the rules are strict:
//!
//! * only programs from the list below, each with fixed arguments; nothing from a project's
//!   files or from the page ever becomes part of a command;
//! * found by looking through PATH ourselves: only full paths, never the current folder and never
//!   a folder inside a project;
//! * started directly, without a shell; on Windows without a console window. A `.cmd` file (npm
//!   and pnpm there) would need a shell, so its version is read from the package beside it;
//! * a time limit, a limit on how much is read, and a neutral folder to run in.

use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use super::files;
use super::range;
use super::setup::SetupTool;

/// How long one program may take to say its version.
pub const LIMIT: Duration = Duration::from_secs(5);
const MAX_OUTPUT: u64 = 4 * 1024;

pub struct Tool {
    pub id: &'static str,
    pub label: &'static str,
    /// File names to look for, best first (without `.exe`).
    names: &'static [&'static str],
    args: &'static [&'static str],
    /// The package that holds the version when only a `.cmd` file is found (Windows).
    package: Option<&'static str>,
}

const fn tool(
    id: &'static str,
    label: &'static str,
    names: &'static [&'static str],
    args: &'static [&'static str],
) -> Tool {
    Tool {
        id,
        label,
        names,
        args,
        package: None,
    }
}
const fn packaged(id: &'static str, label: &'static str, names: &'static [&'static str]) -> Tool {
    Tool {
        id,
        label,
        names,
        args: &["--version"],
        package: Some(id),
    }
}

/// The whole list. Pluto looks for nothing else.
pub const TOOLS: &[Tool] = &[
    tool("node", "Node.js", &["node"], &["--version"]),
    packaged("npm", "npm", &["npm"]),
    packaged("pnpm", "pnpm", &["pnpm"]),
    packaged("yarn", "Yarn", &["yarn"]),
    tool("bun", "Bun", &["bun"], &["--version"]),
    tool("deno", "Deno", &["deno"], &["--version"]),
    tool("python", "Python", PYTHON, &["--version"]),
    tool("uv", "uv", &["uv"], &["--version"]),
    tool("poetry", "Poetry", &["poetry"], &["--version"]),
    tool("git", "Git", &["git"], &["--version"]),
    tool("rustc", "Rust", &["rustc"], &["--version"]),
    tool("cargo", "Cargo", &["cargo"], &["--version"]),
    tool("go", "Go", &["go"], &["version"]),
    tool("java", "Java", &["java"], &["-version"]),
    tool("dotnet", ".NET", &["dotnet"], &["--version"]),
    tool("php", "PHP", &["php"], &["--version"]),
    tool("ruby", "Ruby", &["ruby"], &["--version"]),
    tool("docker", "Docker", &["docker"], &["--version"]),
];
const PYTHON: &[&str] = if cfg!(windows) {
    &["python", "py"]
} else {
    &["python3", "python"]
};

pub fn find(id: &str) -> Option<&'static Tool> {
    TOOLS.iter().find(|t| t.id == id)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum ToolState {
    /// Found, and it fits what the project asks for.
    Ok,
    /// Found, but the project asks for another version.
    Other,
    /// Found, but Pluto can't compare the versions.
    Unsure,
    Missing,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct ToolCheck {
    pub tool: String,
    pub label: String,
    pub want: String,
    pub found: Option<String>,
    pub state: ToolState,
}

/// One entry of the list, for the "Add a program" menu.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct ToolChoice {
    pub tool: String,
    pub label: String,
}

pub fn choices() -> Vec<ToolChoice> {
    TOOLS
        .iter()
        .map(|t| ToolChoice {
            tool: t.id.into(),
            label: t.label.into(),
        })
        .collect()
}

/// Starts a program and returns what it printed. Apart from tests there is one: [`Direct`].
pub trait Launcher: Sync {
    fn run(&self, program: &Path, args: &[&str], cwd: &Path, path: &str) -> Option<String>;
}

/// Starts the program itself: no shell, no window, no input, killed after [`LIMIT`].
pub struct Direct;

impl Launcher for Direct {
    fn run(&self, program: &Path, args: &[&str], cwd: &Path, path: &str) -> Option<String> {
        run_program(program, args, cwd, Some(path), LIMIT)
            .filter(|o| o.code == Some(0))
            .map(|o| o.text)
    }
}

pub(crate) struct Output {
    /// 0 = it worked.
    pub code: Option<i32>,
    pub text: String,
}

/// Runs one program directly and collects the first few kilobytes it prints.
pub(crate) fn run_program(
    program: &Path,
    args: &[&str],
    cwd: &Path,
    path: Option<&str>,
    limit: Duration,
) -> Option<Output> {
    let mut command = Command::new(program);
    command
        .args(args)
        .current_dir(cwd)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        // Asking for a version must not download or install one.
        .env("RUSTUP_AUTO_INSTALL", "0")
        .env("GOTOOLCHAIN", "local")
        .env("COREPACK_ENABLE_NETWORK", "0")
        .env("COREPACK_ENABLE_DOWNLOAD_PROMPT", "0")
        .env("DOTNET_CLI_TELEMETRY_OPTOUT", "1")
        .env("DOTNET_NOLOGO", "1")
        .env_remove("NODE_OPTIONS");
    if let Some(path) = path {
        command.env("PATH", path);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    let mut child = command.spawn().ok()?;
    // Read on threads of their own: a program that never closes its output can't hold us up.
    let (tx, rx) = mpsc::channel();
    let pipes: [Option<Box<dyn Read + Send>>; 2] = [
        child.stdout.take().map(|p| Box::new(p) as _),
        child.stderr.take().map(|p| Box::new(p) as _),
    ];
    for (i, pipe) in pipes.into_iter().enumerate() {
        let tx = tx.clone();
        if let Some(pipe) = pipe {
            std::thread::spawn(move || {
                let mut bytes = Vec::new();
                let _ = pipe.take(MAX_OUTPUT).read_to_end(&mut bytes);
                let _ = tx.send((i, String::from_utf8_lossy(&bytes).into_owned()));
            });
        }
    }
    drop(tx);
    let until = Instant::now() + limit;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Some(status),
            Ok(None) if Instant::now() < until => std::thread::sleep(Duration::from_millis(10)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                break None;
            }
        }
    }?;
    let mut texts = [String::new(), String::new()];
    while let Ok((i, text)) = rx.recv_timeout(Duration::from_millis(500)) {
        texts[i] = text;
    }
    Some(Output {
        code: status.code(),
        text: texts.join("\n"),
    })
}

/// Where to look and how to run.
pub struct Finder<'a> {
    dirs: Vec<PathBuf>,
    /// A folder of Pluto's own: a project's folder could change what a program does.
    cwd: PathBuf,
    launcher: &'a dyn Launcher,
}

/// The folders to look in: PATH's, then the usual places that an app started from the Mac's
/// Dock doesn't get in its PATH. Full paths only, and none inside `avoid`.
pub fn search_dirs(path: Option<&str>, home: Option<&Path>, avoid: &[PathBuf]) -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = path
        .map(std::env::split_paths)
        .into_iter()
        .flatten()
        .collect();
    if cfg!(target_os = "macos") {
        dirs.extend(["/opt/homebrew/bin", "/usr/local/bin"].map(PathBuf::from));
        if let Some(home) = home {
            dirs.extend(
                [".cargo/bin", ".volta/bin", ".bun/bin", "Library/pnpm"].map(|d| home.join(d)),
            );
        }
    }
    let mut seen = std::collections::HashSet::new();
    dirs.retain(|d| {
        d.is_absolute() && !avoid.iter().any(|a| d.starts_with(a)) && seen.insert(d.clone())
    });
    dirs
}

impl<'a> Finder<'a> {
    pub fn new(cwd: &Path, avoid: &[PathBuf], launcher: &'a dyn Launcher) -> Self {
        let path = std::env::var("PATH").ok();
        #[allow(deprecated)] // right on macOS, the only place it is used
        let home = std::env::home_dir();
        Self::in_dirs(
            search_dirs(path.as_deref(), home.as_deref(), avoid),
            cwd,
            launcher,
        )
    }

    pub fn in_dirs(dirs: Vec<PathBuf>, cwd: &Path, launcher: &'a dyn Launcher) -> Self {
        Self {
            dirs,
            cwd: cwd.to_owned(),
            launcher,
        }
    }

    /// The full path of a program that can be started without a shell.
    pub fn program(&self, name: &str) -> Option<PathBuf> {
        self.dirs
            .iter()
            .map(|d| d.join(format!("{name}{}", std::env::consts::EXE_SUFFIX)))
            .find(|p| p.is_file() && !is_install_prompt(p))
    }

    /// `(on this PC, its version)`.
    fn look(&self, tool: &Tool) -> (bool, Option<String>) {
        let path = std::env::join_paths(&self.dirs)
            .ok()
            .and_then(|p| p.into_string().ok())
            .unwrap_or_default();
        let mut present = false;
        for name in tool.names {
            if let Some(program) = self.program(name) {
                if let Some(version) = self
                    .launcher
                    .run(&program, tool.args, &self.cwd, &path)
                    .and_then(|said| range::find_version(&said))
                {
                    return (true, Some(version));
                }
                // Windows' "python" that only opens the Store fails here: keep looking.
                present |= tool.id != "python";
            }
        }
        if let Some(package) = tool.package {
            for dir in &self.dirs {
                if files::is_file(dir, &format!("{}.cmd", tool.names[0])) {
                    return (true, package_version(dir, package));
                }
            }
        }
        (present, None)
    }

    /// Look for each program, all at the same time.
    pub fn check(&self, wanted: &[SetupTool]) -> Vec<ToolCheck> {
        std::thread::scope(|scope| {
            let jobs: Vec<_> = wanted
                .iter()
                .filter_map(|w| Some((w, find(&w.tool)?)))
                .map(|(w, tool)| (w, tool, scope.spawn(move || self.look(tool))))
                .collect();
            jobs.into_iter()
                .map(|(w, tool, job)| {
                    let (present, found) = job.join().unwrap_or((false, None));
                    let state = match &found {
                        None if present => ToolState::Unsure,
                        None => ToolState::Missing,
                        Some(v) => match range::satisfies(v, &w.want) {
                            Some(true) => ToolState::Ok,
                            Some(false) => ToolState::Other,
                            None => ToolState::Unsure,
                        },
                    };
                    ToolCheck {
                        tool: w.tool.clone(),
                        label: tool.label.into(),
                        want: w.want.clone(),
                        found,
                        state,
                    }
                })
                .collect()
        })
    }
}

/// The version in `node_modules/<package>/package.json` beside a `.cmd` file.
fn package_version(dir: &Path, package: &str) -> Option<String> {
    let folder = dir.join("node_modules").join(package);
    let text = files::read_small(&folder, "package.json")?;
    let json: serde_json::Value = serde_json::from_str(&text).ok()?;
    range::find_version(json.get("version")?.as_str()?)
}

/// macOS keeps stand-ins in /usr/bin that open an "install developer tools" window when the real
/// program isn't there. Those are not run unless the tools are installed.
fn is_install_prompt(program: &Path) -> bool {
    if !cfg!(target_os = "macos") || !program.starts_with("/usr/bin") {
        return false;
    }
    let any = |places: &[&str]| places.iter().any(|p| Path::new(p).exists());
    match program.file_name().and_then(|n| n.to_str()) {
        Some("java") => std::fs::read_dir("/Library/Java/JavaVirtualMachines")
            .map_or(true, |mut d| d.next().is_none()),
        Some("git" | "python3") => !any(&[
            "/Library/Developer/CommandLineTools/usr/bin/git",
            "/Applications/Xcode.app/Contents/Developer",
        ]),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::sync::Mutex;

    use super::*;

    type Started = (PathBuf, Vec<String>, PathBuf);

    /// Records what would have been started.
    #[derive(Default)]
    struct Fake {
        started: Mutex<Vec<Started>>,
        says: Option<&'static str>,
    }
    impl Launcher for Fake {
        fn run(&self, program: &Path, args: &[&str], cwd: &Path, _path: &str) -> Option<String> {
            self.started.lock().unwrap().push((
                program.to_owned(),
                args.iter().map(|a| (*a).to_owned()).collect(),
                cwd.to_owned(),
            ));
            self.says.map(str::to_owned)
        }
    }
    fn want(tool: &str, want: &str) -> SetupTool {
        SetupTool {
            tool: tool.into(),
            want: want.into(),
        }
    }
    fn exe(name: &str) -> String {
        format!("{name}{}", std::env::consts::EXE_SUFFIX)
    }

    #[test]
    fn only_listed_programs_start_directly_with_fixed_arguments_in_plutos_folder() {
        let dir = tempfile::tempdir().unwrap();
        let bin = dir.path().join("bin");
        fs::create_dir(&bin).unwrap();
        for t in TOOLS {
            fs::write(bin.join(exe(t.names[0])), "").unwrap();
        }
        fs::write(bin.join(exe("evil")), "").unwrap();
        let fake = Fake {
            says: Some("v22.1.0"),
            ..Fake::default()
        };
        let finder = Finder::in_dirs(vec![bin.clone()], dir.path(), &fake);
        let mut all: Vec<SetupTool> = TOOLS.iter().map(|t| want(t.id, "")).collect();
        // Hostile entries are dropped, and a hostile "version" never reaches the command.
        all.push(want("evil", ""));
        all.push(want("node && calc", ""));
        all.push(want("git", "; calc"));
        let checks = finder.check(&all);
        assert_eq!(checks.len(), TOOLS.len() + 1);
        assert!(checks[..TOOLS.len()]
            .iter()
            .all(|c| c.state == ToolState::Ok));
        assert_eq!(checks[TOOLS.len()].state, ToolState::Unsure);

        let started = fake.started.lock().unwrap();
        assert_eq!(started.len(), TOOLS.len() + 1);
        for (program, args, cwd) in started.iter() {
            let name = program.file_stem().unwrap().to_string_lossy().into_owned();
            assert!(
                !["sh", "bash", "cmd", "powershell", "pwsh", "env"].contains(&name.as_str()),
                "no shell"
            );
            let listed = TOOLS.iter().find(|t| t.names[0] == name).unwrap();
            assert_eq!(args, listed.args);
            assert_eq!(cwd, dir.path());
            assert_eq!(program.parent().unwrap(), bin);
        }
    }

    #[test]
    fn never_looks_in_the_current_folder_or_inside_a_project() {
        let project = tempfile::tempdir().unwrap();
        let inside = project.path().join("node_modules/.bin");
        fs::create_dir_all(&inside).unwrap();
        let outside = tempfile::tempdir().unwrap();
        let path = std::env::join_paths([
            Path::new("."),
            Path::new(""),
            Path::new("node_modules/.bin"),
            &inside,
            outside.path(),
            outside.path(),
        ])
        .unwrap()
        .into_string()
        .unwrap();
        let dirs = search_dirs(Some(&path), None, &[project.path().to_owned()]);
        assert_eq!(dirs.iter().filter(|d| **d == outside.path()).count(), 1);
        assert!(dirs
            .iter()
            .all(|d| d.is_absolute() && !d.starts_with(project.path())));
        assert!(search_dirs(None, None, &[]).iter().all(|d| d.is_absolute()));
    }

    #[test]
    fn a_cmd_file_is_never_run_its_package_says_the_version() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("npm.cmd"), "@echo off").unwrap();
        let package = dir.path().join("node_modules/npm");
        fs::create_dir_all(&package).unwrap();
        fs::write(package.join("package.json"), r#"{"version":"10.8.2"}"#).unwrap();
        fs::write(dir.path().join("pnpm.cmd"), "@echo off").unwrap();
        let fake = Fake::default();
        let finder = Finder::in_dirs(vec![dir.path().to_owned()], dir.path(), &fake);
        let checks = finder.check(&[want("npm", ">=10"), want("pnpm", ""), want("yarn", "")]);
        assert_eq!(checks[0].found.as_deref(), Some("10.8.2"));
        assert_eq!(checks[0].state, ToolState::Ok);
        assert_eq!(
            checks[1].state,
            ToolState::Unsure,
            "there, version not known"
        );
        assert_eq!(checks[2].state, ToolState::Missing);
        assert!(fake.started.lock().unwrap().is_empty());
    }

    #[cfg(unix)]
    fn script(dir: &Path, name: &str, body: &str) {
        use std::os::unix::fs::PermissionsExt;
        let path = dir.join(name);
        fs::write(&path, format!("#!/bin/sh\n{body}\n")).unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o755)).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn really_runs_a_program_reads_stderr_and_stops_a_slow_or_noisy_one() {
        let dir = tempfile::tempdir().unwrap();
        script(dir.path(), "java", "echo 'openjdk version \"21.0.1\"' >&2");
        script(dir.path(), "node", "pwd; echo v18.0.0; exit 0");
        script(dir.path(), "git", "exit 1");
        let finder = Finder::in_dirs(vec![dir.path().to_owned()], dir.path(), &Direct);
        let checks = finder.check(&[want("java", ""), want("node", ">=22"), want("git", "")]);
        assert_eq!(checks[0].found.as_deref(), Some("21.0.1"));
        assert_eq!(checks[1].state, ToolState::Other);
        assert_eq!(checks[2].state, ToolState::Unsure);

        script(dir.path(), "slow", "exec sleep 30");
        script(dir.path(), "noisy", "exec yes");
        for name in ["slow", "noisy"] {
            let start = Instant::now();
            let out = run_program(
                &dir.path().join(name),
                &[],
                dir.path(),
                None,
                Duration::from_millis(300),
            );
            assert!(out.is_none_or(|o| o.code != Some(0)), "{name}");
            assert!(start.elapsed() < Duration::from_secs(10), "{name}");
        }
    }

    #[test]
    fn a_missing_program_and_every_choice_is_listed() {
        let dir = tempfile::tempdir().unwrap();
        let finder = Finder::in_dirs(vec![], dir.path(), &Direct);
        assert_eq!(finder.check(&[want("go", "")])[0].state, ToolState::Missing);
        assert_eq!(choices().len(), TOOLS.len());
        let _ = Finder::new(dir.path(), &[], &Direct); // reads the real PATH without failing
    }
}
