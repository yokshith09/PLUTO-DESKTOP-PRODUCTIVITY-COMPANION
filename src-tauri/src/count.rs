//! The anonymous daily count, the network half (the rule is `pluto_core::count`).
//!
//! On by default with no switch for now (owner, 2026-11-24); what it sends is described on the
//! website's privacy page. It runs only in builds made with `PLUTO_COUNT_URL` set (the release
//! workflow sets it), so development and test runs are never counted.
//!
//! Every hour while Pluto is open it asks the core rule what to send today: hello on first open,
//! otherwise one ping per UTC day, and one more on a day somebody used it ([`used`]). Failures are silent and retried an hour later.

use std::path::PathBuf;
use std::sync::atomic::{AtomicI32, Ordering};
use std::time::Duration;

use chrono::Datelike;
use pluto_core::count::{self, Action, CountState};

/// Set at build time, e.g. `https://pluto-api.<account>.workers.dev`. Unset: nothing is sent.
const BASE: Option<&str> = option_env!("PLUTO_COUNT_URL");
const VERSION: &str = env!("CARGO_PKG_VERSION");
const EVERY: Duration = Duration::from_secs(60 * 60);
/// What the Windows uninstaller starts Pluto with.
pub const REMOVED_FLAG: &str = "--uninstalled";
const FIRST_DELAY: Duration = Duration::from_secs(20);

/// The last UTC day somebody used Pluto, as a day number. Only the day: nothing about what or when.
static USED: AtomicI32 = AtomicI32::new(i32::MIN);

fn day_number(day: chrono::NaiveDate) -> i32 {
    day.num_days_from_ce()
}

/// Somebody opened the dashboard or picked up the pet. Only a click or a key does that; Pluto
/// starting with the computer does not.
pub fn used() {
    USED.store(
        day_number(chrono::Utc::now().date_naive()),
        Ordering::Relaxed,
    );
}

fn used_on(day: chrono::NaiveDate) -> bool {
    USED.load(Ordering::Relaxed) == day_number(day)
}

/// The server's address, in builds that have one. Invites (`invites.rs`) ask the same server.
pub fn base() -> Option<String> {
    BASE.map(|b| b.trim_end_matches('/').to_owned())
        .filter(|b| b.starts_with("https://"))
}

/// The HTTPS client for Pluto's own server.
pub fn client() -> Option<reqwest::Client> {
    let _ = rustls::crypto::ring::default_provider().install_default();
    reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent(concat!("Pluto/", env!("CARGO_PKG_VERSION")))
        .build()
        .inspect_err(|error| tracing::warn!(%error, "couldn't start the HTTPS client"))
        .ok()
}

pub fn start(data_dir: PathBuf) {
    let Some(base) = base() else {
        tracing::debug!("anonymous count off in this build (no PLUTO_COUNT_URL)");
        return;
    };
    let Some(client) = client() else {
        return;
    };
    tauri::async_runtime::spawn(async move {
        // Let the app finish starting before the first request.
        tokio::time::sleep(FIRST_DELAY).await;
        let (mut state, new) = count::load(&data_dir);
        if new && count::save(&data_dir, &state).is_err() {
            // Without a saved number every start would look like a new install: send nothing.
            tracing::warn!("anonymous count: couldn't save the install number; not counting");
            return;
        }
        loop {
            // Twice: on a day somebody used it, "open" goes first and "used" right after.
            once(&client, &base, &data_dir, &mut state).await;
            once(&client, &base, &data_dir, &mut state).await;
            tokio::time::sleep(EVERY).await;
        }
    });
}

/// `Pluto --uninstalled`: the Windows uninstaller runs this just before it deletes the files
/// (`windows/hooks.nsh`), never during an update. It says once "this install was removed" and ends,
/// after five seconds at the latest. `None`: not that, start as usual.
pub fn removed_main(args: &[String]) -> Option<i32> {
    if !args.iter().skip(1).any(|a| a == REMOVED_FLAG) {
        return None;
    }
    let (Some(base), Some(client), Some(dir)) = (base(), client(), crate::mcp::data_dir()) else {
        return Some(0);
    };
    let (mut state, new) = count::load(&dir);
    if new {
        return Some(0);
    }
    if let Ok(runtime) = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
    {
        runtime.block_on(async {
            let say = send(&client, &base, &dir, &mut state, Action::Removed);
            let _ = tokio::time::timeout(Duration::from_secs(5), say).await;
        });
    }
    Some(0)
}

async fn once(client: &reqwest::Client, base: &str, dir: &std::path::Path, state: &mut CountState) {
    let today = chrono::Utc::now().date_naive();
    let action = count::next_action(state, today, used_on(today));
    send(client, base, dir, state, action).await;
}

async fn send(
    client: &reqwest::Client,
    base: &str,
    dir: &std::path::Path,
    state: &mut CountState,
    action: Action,
) {
    let today = chrono::Utc::now().date_naive();
    let path = match action {
        Action::Hello => "/v1/hello",
        Action::Ping | Action::PingUsed => "/v1/ping",
        Action::Removed => "/v1/removed",
        Action::Nothing => return,
    };
    let Some(body) = count::body(state, action, count::os_name(), VERSION) else {
        return;
    };
    let reply = match client
        .post(format!("{base}{path}"))
        .header("content-type", "application/json")
        .body(body)
        .send()
        .await
    {
        Ok(res) => {
            let status = res.status().as_u16();
            let text = res.text().await.unwrap_or_default();
            count::read_reply(action, status, &text)
        }
        Err(_) => count::Reply::TryLater,
    };
    tracing::debug!(?action, ?reply, "anonymous count");
    if count::apply(state, &reply, today) {
        if let Err(error) = count::save(dir, state) {
            tracing::warn!(%error, "anonymous count: couldn't save");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_uninstaller_s_flag_ends_the_program_and_the_installer_uses_that_flag() {
        let args = |a: &[&str]| a.iter().map(|s| (*s).to_owned()).collect::<Vec<_>>();
        assert_eq!(removed_main(&args(&["pluto.exe"])), None);
        assert_eq!(removed_main(&args(&["pluto.exe", "--hidden"])), None);
        let hooks = include_str!("../windows/hooks.nsh");
        let hook = hooks.split("!macro NSIS_HOOK_PREUNINSTALL").nth(1).unwrap();
        assert!(hook.contains(REMOVED_FLAG));
        assert!(hook.contains("$UpdateMode <> 1"), "an update is no removal");
    }

    #[test]
    fn use_counts_for_its_own_day_only() {
        let today = chrono::Utc::now().date_naive();
        used();
        assert!(used_on(today));
        assert!(!used_on(today + chrono::Days::new(1)));
    }
}
