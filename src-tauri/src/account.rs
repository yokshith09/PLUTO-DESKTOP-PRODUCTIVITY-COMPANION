//! Signing in, the network half (ON-2); the rules are `pluto_core::account`, and the server is
//! `server/src/online.ts`, apart from the anonymous count: no request here carries the install
//! number, and the count never carries an account.
//!
//! Nothing is sent until the person asks for a code. This computer's key is kept where the vault's
//! is (Credential Manager, Keychain) and never in a file, a log, an export or an assistant's reach.
//! Without such a place there is no signing in. Only the dashboard may call these commands.
//!
//! Unverified with a real server and mailbox: nobody has tried them together.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use pluto_core::account::{self, Account, AccountPhase, Ask, No};
use pluto_core::count;
use pluto_core::error::{AppError, Result};
use pluto_core::vault::{Key, KeyStore};
use tauri::State;
use tokio::sync::Mutex;

use crate::ipc::AppPaths;

/// Set at build time, e.g. `https://pluto-online.<account>.workers.dev`. Unset: no signing in.
const BASE: Option<&str> = option_env!("PLUTO_ONLINE_URL");
/// The key's name beside the vaults' keys.
const NAME: &str = "sign-in";
/// Only the address as typed, so the page can say who is signed in. Deleted when signing out.
const FILE: &str = "account.json";

/// The request a code was sent for; kept in memory only.
struct Asked {
    email: String,
    ticket: String,
}
#[derive(Default)]
pub struct AccountState(Mutex<Option<Asked>>);

struct Home {
    base: String,
    keys: Arc<dyn KeyStore>,
    file: PathBuf,
}

impl Home {
    /// `None`: this copy or this computer can't sign in.
    fn open(data_dir: &Path) -> Option<Self> {
        let base = BASE.map(|b| b.trim_end_matches('/').to_owned())?;
        let keys = crate::vault_os::key_store();
        (base.starts_with("https://") && keys.available()).then(|| Self {
            base,
            keys,
            file: data_dir.join(FILE),
        })
    }

    fn email(&self) -> Option<String> {
        serde_json::from_slice(&std::fs::read(&self.file).ok()?).ok()
    }

    fn keep(&self, key: &Key, email: &str) -> Result<()> {
        self.keys.set(NAME, key)?;
        if serde_json::to_vec(email).is_ok_and(|v| std::fs::write(&self.file, v).is_err()) {
            // Still signed in; the page just can't say which address it was.
            tracing::warn!("couldn't keep the address of the account");
        }
        Ok(())
    }

    fn forget(&self) -> Result<()> {
        forget(&*self.keys, &self.file)
    }

    async fn ask(&self, what: &Ask, key: Option<&Key>) -> std::result::Result<(u16, String), No> {
        let client = crate::count::client().ok_or(No::Offline)?;
        let url = format!("{}{}", self.base, what.path());
        let mut req = match what.body() {
            Some(body) => client
                .post(url)
                .header("content-type", "application/json")
                .body(body),
            None => client.get(url),
        };
        if let Some(key) = key {
            let mut value = reqwest::header::HeaderValue::from_str(&format!(
                "Bearer {}",
                account::key_text(key).as_str()
            ))
            .map_err(|_| No::Offline)?;
            value.set_sensitive(true);
            req = req.header("authorization", value);
        }
        let offline = |error: reqwest::Error| {
            tracing::info!(%error, "couldn't ask the account server");
            No::Offline
        };
        let res = req.send().await.map_err(offline)?;
        let status = res.status().as_u16();
        Ok((status, res.text().await.map_err(offline)?))
    }

    async fn look(&self) -> Result<Account> {
        let Some(key) = self.keys.get(NAME)? else {
            return Ok(Account::empty(AccountPhase::SignedOut));
        };
        let answer = self.ask(&Ask::Me, Some(&key)).await;
        match answer.and_then(|(s, b)| account::read_me(s, &b, self.email())) {
            Ok(a) => Ok(a),
            Err(No::SignedOut) => {
                self.forget()?;
                Ok(Account::empty(AccountPhase::SignedOut))
            }
            Err(_) => Ok(Account {
                email: self.email(),
                ..Account::empty(AccountPhase::Offline)
            }),
        }
    }

    /// Something only a signed-in computer may ask.
    async fn act(&self, what: &Ask) -> Result<std::result::Result<(), No>> {
        let Some(key) = self.keys.get(NAME)? else {
            return Ok(Err(No::SignedOut));
        };
        let answer = self.ask(what, Some(&key)).await;
        Ok(answer.and_then(|(s, b)| account::read_done(s, &b)))
    }
}

fn forget(keys: &dyn KeyStore, file: &Path) -> Result<()> {
    keys.delete(NAME)?;
    match std::fs::remove_file(file) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(AppError::io(
            "Pluto couldn't delete the file that holds your account's address.",
        )),
        _ => Ok(()),
    }
}

/// "Delete all data": this computer forgets the account. The account itself stays.
pub fn forget_here(data_dir: &Path) -> Result<()> {
    forget(&*crate::vault_os::key_store(), &data_dir.join(FILE))
}

fn home(paths: &AppPaths) -> Result<Home> {
    Home::open(&paths.data_dir).ok_or_else(|| {
        AppError::validation(
            "account",
            "Signing in isn't possible in this copy of Pluto.",
        )
    })
}

/// Who is signed in. Asks the server only when somebody is.
#[tauri::command]
pub async fn account_look(paths: State<'_, AppPaths>) -> Result<Account> {
    match Home::open(&paths.data_dir) {
        Some(home) => home.look().await,
        None => Ok(Account::empty(AccountPhase::Off)),
    }
}

/// Email a code. `adult`: the person ticked that they are 18 or over.
#[tauri::command]
pub async fn account_send_code(
    email: String,
    adult: bool,
    paths: State<'_, AppPaths>,
    state: State<'_, AccountState>,
) -> Result<()> {
    let email = account::clean_email(&email)
        .ok_or_else(|| AppError::validation("email", "That email address doesn't look right."))?;
    if !adult {
        return Err(AppError::validation(
            "adult",
            "Accounts are for people who are 18 or over.",
        ));
    }
    let what = Ask::Code {
        email: email.clone(),
    };
    let (status, body) = home(&paths)?.ask(&what, None).await?;
    let ticket = account::read_ticket(status, &body)?;
    *state.0.lock().await = Some(Asked { email, ticket });
    Ok(())
}

#[tauri::command]
pub async fn account_sign_in(
    code: String,
    paths: State<'_, AppPaths>,
    state: State<'_, AccountState>,
) -> Result<Account> {
    let code = account::clean_code(&code)
        .ok_or_else(|| AppError::validation("code", "The code is six digits."))?;
    let home = home(&paths)?;
    let mut asked = state.0.lock().await;
    let Some(a) = asked.as_ref() else {
        return Err(No::Said("That code doesn't work any more. Ask for a new one.").into());
    };
    let what = Ask::SignIn {
        ticket: a.ticket.clone(),
        code,
        os: count::os_name(),
    };
    let (status, body) = home.ask(&what, None).await?;
    let key = account::read_signed_in(status, &body)?;
    home.keep(&key, &a.email)?;
    *asked = None;
    home.look().await
}

/// Sign out here, or on every computer. Here it always works, also without a connection: the key
/// is gone from this computer, and the server drops it after 90 days of no use.
#[tauri::command]
pub async fn account_sign_out(everywhere: bool, paths: State<'_, AppPaths>) -> Result<Account> {
    let home = home(&paths)?;
    match home.act(&Ask::SignOut { everywhere }).await? {
        Ok(()) | Err(No::SignedOut) => {}
        Err(no) if everywhere => return Err(no.into()),
        Err(_) => tracing::info!("signed out here without the server"),
    }
    home.forget()?;
    Ok(Account::empty(AccountPhase::SignedOut))
}

/// Delete the account on the server, then forget it here.
#[tauri::command]
pub async fn account_delete(paths: State<'_, AppPaths>) -> Result<Account> {
    let home = home(&paths)?;
    match home.act(&Ask::Delete).await? {
        Ok(()) => {}
        // Only a signed-in computer can delete: never say "deleted" when it wasn't.
        Err(No::SignedOut) => {
            home.forget()?;
            return Err(No::Said(
                "This computer is signed out, so the account was not deleted. Sign in again to delete it.",
            )
            .into());
        }
        Err(no) => return Err(no.into()),
    }
    home.forget()?;
    Ok(Account::empty(AccountPhase::SignedOut))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::sync::Mutex as StdMutex;
    use zeroize::Zeroizing;

    #[derive(Default)]
    struct Keys(StdMutex<Option<[u8; 32]>>);
    impl KeyStore for Keys {
        fn available(&self) -> bool {
            true
        }
        fn get(&self, _: &str) -> Result<Option<Key>> {
            Ok(self.0.lock().unwrap().map(|k| Box::new(Zeroizing::new(k))))
        }
        fn set(&self, _: &str, key: &Key) -> Result<()> {
            *self.0.lock().unwrap() = Some(***key);
            Ok(())
        }
        fn delete(&self, _: &str) -> Result<()> {
            *self.0.lock().unwrap() = None;
            Ok(())
        }
    }

    /// A signed-in computer, and a server that gives one answer and returns what it was asked.
    fn setup(
        dir: &Path,
        status: u16,
        body: &'static str,
    ) -> (Home, std::thread::JoinHandle<String>) {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let home = Home {
            base: format!("http://{}", server.local_addr().unwrap()),
            keys: Arc::new(Keys(StdMutex::new(Some([0xab; 32])))),
            file: dir.join(FILE),
        };
        std::fs::write(&home.file, r#""sam@example.com""#).unwrap();
        let asked = std::thread::spawn(move || {
            let (mut s, _) = server.accept().unwrap();
            let mut buf = vec![0; 8192];
            let n = s.read(&mut buf).unwrap();
            write!(
                s,
                "HTTP/1.1 {status} X\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
                body.len()
            )
            .unwrap();
            String::from_utf8_lossy(&buf[..n]).into_owned()
        });
        (home, asked)
    }

    #[tokio::test]
    async fn looking_sends_the_key_and_shows_the_address_kept_here() {
        let dir = tempfile::tempdir().unwrap();
        let (home, asked) = setup(
            dir.path(),
            200,
            r#"{"joined_day":"2027-01-10","computers":[]}"#,
        );
        let a = home.look().await.unwrap();
        assert_eq!(
            (a.phase, a.email.as_deref()),
            (AccountPhase::SignedIn, Some("sam@example.com"))
        );
        let asked = asked.join().unwrap();
        assert!(asked.starts_with("GET /v1/account/me "));
        assert!(asked.contains(&format!("authorization: Bearer {}", "ab".repeat(32))));
        assert!(!asked.contains("sam@"), "the address is not sent again");
    }

    #[tokio::test]
    async fn signed_out_elsewhere_forgets_the_key_and_trouble_does_not() {
        let dir = tempfile::tempdir().unwrap();
        let (home, _asked) = setup(dir.path(), 500, "{}");
        assert_eq!(home.look().await.unwrap().phase, AccountPhase::Offline);
        assert!(home.keys.get(NAME).unwrap().is_some() && home.file.exists());

        let (home, _asked) = setup(dir.path(), 401, r#"{"reason":"signed-out"}"#);
        assert_eq!(home.look().await.unwrap().phase, AccountPhase::SignedOut);
        assert!(home.keys.get(NAME).unwrap().is_none() && !home.file.exists());
        home.forget().unwrap(); // nothing left to forget is fine
    }

    #[tokio::test]
    async fn without_a_key_nothing_is_asked() {
        let dir = tempfile::tempdir().unwrap();
        let home = Home {
            base: "http://127.0.0.1:1".into(),
            keys: Arc::new(Keys::default()),
            file: dir.path().join(FILE),
        };
        assert_eq!(home.look().await.unwrap().phase, AccountPhase::SignedOut);
        assert_eq!(home.act(&Ask::Delete).await.unwrap(), Err(No::SignedOut));
    }
}
