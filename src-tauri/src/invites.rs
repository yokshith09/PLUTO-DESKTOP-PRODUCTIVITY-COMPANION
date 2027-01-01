//! Invite a friend, the network half (FR-122, ON-0); the rules are `pluto_core::invites`, and who
//! gets what is decided by the server (`server/src/referral.ts`).
//!
//! Nothing is sent until the person opens "Invite a friend" and presses the button there. Then it
//! is the random install number and its token (the daily count's own, `count.json`), plus the code
//! typed or the character chosen. Only the dashboard may call these commands.
//!
//! Unverified with the real server: its invites part is not live yet.

use std::path::Path;
use std::sync::Arc;

use pluto_core::count::{self, CountState};
use pluto_core::error::{AppError, Result};
use pluto_core::invites::{self, Ask, InviteCharacter, InvitePhase, InviteStatus, Invites, Reply};
use pluto_core::pets::{self, PetSource};
use pluto_core::settings_service::SettingsService;
use serde_json::json;
use tauri::{AppHandle, Manager, State};

use crate::ipc::AppPaths;

/// Where the nine characters are in the installed app; `pets.rs` shows the unlocked ones.
pub const FOLDER: &str = "packs-invites";

/// The characters this person has unlocked, as remembered on this computer.
pub async fn unlocked(settings: &SettingsService) -> Vec<String> {
    let saved = settings.get_pref(invites::PREF).await.ok().flatten();
    invites::known(
        saved
            .and_then(|v| serde_json::from_value::<Vec<String>>(v).ok())
            .unwrap_or_default(),
    )
}

/// Remember what the server says is unlocked. Only ever adds: a character you have is yours.
async fn remember(settings: &SettingsService, now: &[String]) -> Result<()> {
    let had = unlocked(settings).await;
    let all = invites::known(had.iter().chain(now).cloned());
    if all != had {
        settings.set_pref(invites::PREF, json!(all)).await?;
    }
    Ok(())
}

async fn characters(app: &AppHandle, settings: &SettingsService) -> Vec<InviteCharacter> {
    let mine = unlocked(settings).await;
    let Ok(dir) = app.path().resource_dir().map(|d| d.join(FOLDER)) else {
        return Vec::new();
    };
    tauri::async_runtime::spawn_blocking(move || {
        invites::UNLOCKABLE
            .iter()
            .filter_map(|id| pets::check(&dir.join(id), PetSource::Builtin).ok())
            .map(|(pack, _)| InviteCharacter {
                unlocked: mine.contains(&pack.id),
                pack,
            })
            .collect()
    })
    .await
    .unwrap_or_default()
}

/// Ask the server one thing. `state` is this install as the daily count knows it.
async fn ask(client: &reqwest::Client, base: &str, state: &CountState, what: &Ask) -> Reply {
    let Some(body) = what.body(state) else {
        return Reply::Phase(InvitePhase::NotReady);
    };
    let sent = client
        .post(format!("{base}{}", what.path()))
        .header("content-type", "application/json")
        .body(body)
        .send()
        .await;
    match sent {
        Ok(res) => {
            let status = res.status().as_u16();
            match res.text().await {
                Ok(text) => invites::read_reply(status, &text),
                Err(_) => Reply::Phase(InvitePhase::Offline),
            }
        }
        Err(error) => {
            tracing::info!(%error, "couldn't ask about invites");
            Reply::Phase(InvitePhase::Offline)
        }
    }
}

async fn ask_server(data_dir: &Path, what: &Ask) -> Reply {
    let Some(base) = crate::count::base() else {
        return Reply::Phase(InvitePhase::Off);
    };
    let Some(client) = crate::count::client() else {
        return Reply::Phase(InvitePhase::Offline);
    };
    // Only read: making and keeping the install number is the daily count's job.
    let (state, new) = count::load(data_dir);
    if new {
        return Reply::Phase(InvitePhase::NotReady);
    }
    ask(&client, &base, &state, what).await
}

async fn page(
    app: &AppHandle,
    settings: &SettingsService,
    phase: InvitePhase,
    status: Option<InviteStatus>,
) -> Invites {
    Invites {
        phase,
        status,
        characters: characters(app, settings).await,
    }
}

/// The characters, without asking anybody anything.
#[tauri::command]
pub async fn invites_look(
    app: AppHandle,
    settings: State<'_, Arc<SettingsService>>,
) -> Result<Invites> {
    let phase = if crate::count::base().is_some() {
        InvitePhase::NotAsked
    } else {
        InvitePhase::Off
    };
    Ok(page(&app, &settings, phase, None).await)
}

/// My code, my friends and my characters. The first time, the server makes the code.
#[tauri::command]
pub async fn invites_status(
    app: AppHandle,
    paths: State<'_, AppPaths>,
    settings: State<'_, Arc<SettingsService>>,
) -> Result<Invites> {
    match ask_server(&paths.data_dir, &Ask::Status).await {
        Reply::Status(s) => {
            remember(&settings, &s.unlocked).await?;
            Ok(page(&app, &settings, InvitePhase::Open, Some(s)).await)
        }
        Reply::No(_) => Ok(page(&app, &settings, InvitePhase::Offline, None).await),
        Reply::Phase(phase) => Ok(page(&app, &settings, phase, None).await),
    }
}

async fn act(
    app: &AppHandle,
    paths: &AppPaths,
    settings: &SettingsService,
    what: Ask,
) -> Result<Invites> {
    match ask_server(&paths.data_dir, &what).await {
        Reply::Status(s) => {
            remember(settings, &s.unlocked).await?;
            Ok(page(app, settings, InvitePhase::Open, Some(s)).await)
        }
        Reply::No(why) => Err(AppError::validation("invites", why)),
        Reply::Phase(phase) => Err(invites::cant(phase)),
    }
}

/// "A friend invited me."
#[tauri::command]
pub async fn invites_redeem(
    code: String,
    app: AppHandle,
    paths: State<'_, AppPaths>,
    settings: State<'_, Arc<SettingsService>>,
) -> Result<Invites> {
    let code = invites::clean_code(&code).ok_or_else(|| {
        AppError::validation("code", "A code has 8 letters and numbers, like ABCD-2345.")
    })?;
    act(&app, &paths, &settings, Ask::Redeem(code)).await
}

/// Choose a character.
#[tauri::command]
pub async fn invites_claim(
    item: String,
    app: AppHandle,
    paths: State<'_, AppPaths>,
    settings: State<'_, Arc<SettingsService>>,
) -> Result<Invites> {
    if !invites::UNLOCKABLE.contains(&item.as_str()) {
        return Err(AppError::validation(
            "item",
            "That character can't be unlocked.",
        ));
    }
    act(&app, &paths, &settings, Ask::Claim(item)).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use pluto_core::bus::EventBus;
    use pluto_core::clock::FakeClock;
    use pluto_core::db::Database;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    /// A server that answers one request with these words, and hands back what it was asked.
    async fn answering(
        status: &'static str,
        body: &'static str,
    ) -> (String, tokio::task::JoinHandle<String>) {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let seen = tokio::spawn(async move {
            let (mut s, _) = listener.accept().await.unwrap();
            let mut got = String::new();
            let mut buf = [0u8; 4096];
            while !got.ends_with('}') {
                let n = s.read(&mut buf).await.unwrap();
                assert!(n > 0, "the request ended early: {got}");
                got.push_str(&String::from_utf8_lossy(&buf[..n]));
            }
            s.write_all(
                format!(
                    "HTTP/1.1 {status}\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
                    body.len()
                )
                .as_bytes(),
            )
            .await
            .unwrap();
            got
        });
        (base, seen)
    }

    fn registered() -> CountState {
        CountState {
            token: Some("a".repeat(64)),
            ..CountState::new()
        }
    }

    fn client() -> reqwest::Client {
        crate::count::client().unwrap()
    }

    #[tokio::test]
    async fn asks_the_right_address_with_only_the_install_and_the_code() {
        let (base, seen) = answering(
            "200 OK",
            r#"{"code":"ABCD2345","friends":{"waiting":0,"active":0},"friends_per_reward":2,"invited":"waiting","credits":0,"unlocked":[]}"#,
        )
        .await;
        let state = registered();
        let reply = ask(&client(), &base, &state, &Ask::Redeem("WXYZ6789".into())).await;
        assert!(matches!(reply, Reply::Status(s) if s.code == "ABCD2345"));
        let got = seen.await.unwrap();
        assert!(
            got.starts_with("POST /v1/referral/redeem HTTP/1.1"),
            "{got}"
        );
        let sent: serde_json::Value =
            serde_json::from_str(got.split("\r\n\r\n").nth(1).unwrap()).unwrap();
        assert_eq!(
            sent,
            json!({ "install_id": state.install_id, "token": "a".repeat(64), "code": "WXYZ6789" })
        );
    }

    #[tokio::test]
    async fn says_plainly_when_the_server_has_no_invites_or_is_not_there() {
        let (base, _seen) = answering("404 Not Found", r#"{"error":"Not found."}"#).await;
        assert_eq!(
            ask(&client(), &base, &registered(), &Ask::Status).await,
            Reply::Phase(InvitePhase::NotOpen)
        );
        // Nobody listens on this one any more.
        assert_eq!(
            ask(&client(), &base, &registered(), &Ask::Status).await,
            Reply::Phase(InvitePhase::Offline)
        );
        assert_eq!(
            ask(&client(), &base, &CountState::new(), &Ask::Status).await,
            Reply::Phase(InvitePhase::NotReady),
            "nothing is sent before this install is known"
        );
    }

    #[tokio::test]
    async fn an_unlocked_character_stays_even_if_the_server_forgets_it() {
        let dir = tempfile::tempdir().unwrap();
        let clock = Arc::new(FakeClock::new(1_800_000_000_000, chrono_tz::Tz::UTC));
        let db = Database::open(&dir.path().join("pluto.db"), EventBus::default()).unwrap();
        let settings = SettingsService::new(Arc::new(db), clock);
        assert!(unlocked(&settings).await.is_empty());
        remember(&settings, &["patch".into(), "bolt".into()])
            .await
            .unwrap();
        assert_eq!(unlocked(&settings).await, ["patch"]);
        remember(&settings, &["zip".into()]).await.unwrap();
        remember(&settings, &[]).await.unwrap();
        assert_eq!(unlocked(&settings).await, ["patch", "zip"]);
    }
}
