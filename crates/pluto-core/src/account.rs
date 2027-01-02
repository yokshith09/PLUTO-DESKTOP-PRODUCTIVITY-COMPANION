//! Signing in, the app's side (ON-2 in `ONLINE_PLAN.md`; owner 2027-01-02): what is asked of the
//! account server and how its answer is read. The server decides everything
//! (`server/src/online.ts`); the request itself is made in the shell, core stays network-free.
//!
//! Optional: no feature that works on this computer may ever need it. There is no password. The
//! person types an address, gets a code by email, and types the code.

use serde::{Deserialize, Serialize};
use zeroize::Zeroizing;

use crate::error::AppError;
use crate::vault::Key;

/// How things stand.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum AccountPhase {
    /// This copy has no address of an account server, or the computer has no safe place for a key.
    Off,
    SignedOut,
    SignedIn,
    /// Signed in here, but the server can't be reached now.
    Offline,
}

/// A computer that is signed in to the account.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct AccountComputer {
    pub os: String,
    pub last_day: String,
    pub this_one: bool,
}

/// Everything Settings shows: also everything the server keeps, apart from the scrambled address.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Account {
    pub phase: AccountPhase,
    /// As typed on this computer. The server doesn't keep it.
    #[cfg_attr(feature = "ts", ts(optional = nullable))]
    pub email: Option<String>,
    #[cfg_attr(feature = "ts", ts(optional = nullable))]
    pub joined_day: Option<String>,
    pub computers: Vec<AccountComputer>,
}

impl Account {
    pub fn empty(phase: AccountPhase) -> Self {
        Self {
            phase,
            email: None,
            joined_day: None,
            computers: Vec::new(),
        }
    }
}

/// What to ask the server.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Ask {
    Code {
        email: String,
    },
    SignIn {
        ticket: String,
        code: String,
        os: &'static str,
    },
    Me,
    SignOut {
        everywhere: bool,
    },
    Delete,
}

impl Ask {
    pub fn path(&self) -> &'static str {
        match self {
            Self::Code { .. } => "/v1/account/code",
            Self::SignIn { .. } => "/v1/account/signin",
            Self::Me => "/v1/account/me",
            Self::SignOut { .. } => "/v1/account/signout",
            Self::Delete => "/v1/account/delete",
        }
    }

    /// Exactly the fields the server accepts. `None`: asked with GET.
    pub fn body(&self) -> Option<String> {
        let v = match self {
            Self::Code { email } => serde_json::json!({ "email": email, "adult": "yes" }),
            Self::SignIn { ticket, code, os } => {
                serde_json::json!({ "ticket": ticket, "code": code, "os": os })
            }
            Self::Me => return None,
            Self::SignOut { everywhere: true } => serde_json::json!({ "everywhere": "yes" }),
            Self::SignOut { everywhere: false } => serde_json::json!({}),
            Self::Delete => serde_json::json!({ "sure": "yes" }),
        };
        Some(v.to_string())
    }
}

/// An address as typed, or `None` if it can't be one. The server checks it properly.
pub fn clean_email(raw: &str) -> Option<String> {
    let e = raw.trim().to_lowercase();
    let (name, host) = e.split_once('@')?;
    let fine = !name.is_empty()
        && e.len() <= 254
        && host.contains('.')
        && !host.contains('@')
        && !host.starts_with('.')
        && !host.ends_with('.')
        && !e.chars().any(|c| c.is_whitespace() || c.is_control());
    fine.then_some(e)
}

/// The six digits, with or without a space in the middle.
pub fn clean_code(raw: &str) -> Option<String> {
    let code: String = raw
        .chars()
        .filter(|c| !c.is_whitespace() && *c != '-')
        .collect();
    (code.len() == 6 && code.bytes().all(|b| b.is_ascii_digit())).then_some(code)
}

/// 64 hexadecimal characters, as the server writes keys.
pub fn key_text(key: &Key) -> Zeroizing<String> {
    let mut text = Zeroizing::new(String::with_capacity(64));
    for b in key.iter() {
        for digit in [b >> 4, b & 15] {
            text.push(char::from_digit(digit.into(), 16).unwrap_or('0'));
        }
    }
    text
}

fn read_key(text: &str) -> Option<Key> {
    if text.len() != 64 || !text.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let mut key: Key = Box::new(Zeroizing::new([0; 32]));
    for (i, byte) in key.iter_mut().enumerate() {
        *byte = u8::from_str_radix(&text[i * 2..i * 2 + 2], 16).ok()?;
    }
    Some(key)
}

/// Why the server said no, in words for the person. Its own words are never shown.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum No {
    /// The key doesn't work any more: signed out elsewhere, or not used for 90 days.
    SignedOut,
    Said(&'static str),
    Offline,
}

impl From<No> for AppError {
    fn from(no: No) -> Self {
        AppError::validation(
            "account",
            match no {
                No::SignedOut => "You are signed out. Sign in again.",
                No::Said(why) => why,
                No::Offline => {
                    "Couldn't reach Pluto's server. Check your connection and try again."
                }
            },
        )
    }
}

#[derive(Deserialize)]
struct Ticket {
    ticket: String,
}
/// The ticket that belongs to the code in the email.
pub fn read_ticket(status: u16, body: &str) -> Result<String, No> {
    let t: Ticket = read(status, body)?;
    let fine = t.ticket.len() == 64 && t.ticket.bytes().all(|b| b.is_ascii_hexdigit());
    fine.then_some(t.ticket).ok_or(No::Offline)
}

/// This computer's key.
pub fn read_signed_in(status: u16, body: &str) -> Result<Key, No> {
    #[derive(Deserialize)]
    struct SignedIn {
        key: String,
    }
    let s: SignedIn = read(status, body)?;
    read_key(&Zeroizing::new(s.key)).ok_or(No::Offline)
}

pub fn read_me(status: u16, body: &str, email: Option<String>) -> Result<Account, No> {
    #[derive(Deserialize)]
    struct Me {
        joined_day: String,
        computers: Vec<AccountComputer>,
    }
    let me: Me = read(status, body)?;
    Ok(Account {
        phase: AccountPhase::SignedIn,
        email,
        joined_day: Some(me.joined_day),
        computers: me.computers,
    })
}

/// For answers that only say whether it worked.
pub fn read_done(status: u16, body: &str) -> Result<(), No> {
    read::<serde_json::Value>(status, body).map(|_| ())
}

fn read<T: serde::de::DeserializeOwned>(status: u16, body: &str) -> Result<T, No> {
    if status == 200 {
        return serde_json::from_str(body).map_err(|_| No::Offline);
    }
    let v: serde_json::Value = serde_json::from_str(body).unwrap_or_default();
    Err(match v["reason"].as_str() {
        Some("signed-out") => No::SignedOut,
        Some("bad-email") => No::Said("That email address doesn't look right."),
        Some("adults-only") => No::Said("Accounts are for people who are 18 or over."),
        Some("wait") => No::Said(
            "Too many codes were asked for. Wait a quarter of an hour; if it still says this, try again tomorrow.",
        ),
        Some("mail") => No::Said("The email couldn't be sent. Try again in a few minutes."),
        Some("wrong-code") if v["left"] == 1 => {
            No::Said("That is not the code. You have one more try.")
        }
        Some("wrong-code") => No::Said("That is not the code. Check the email and try again."),
        Some("expired") => No::Said("That code doesn't work any more. Ask for a new one."),
        Some("closed") => No::Said("Signing in isn't open yet."),
        _ if status == 404 => No::Said("Signing in isn't open yet."),
        _ => No::Offline,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const HEX: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    #[test]
    fn addresses_and_codes_are_read_however_they_are_typed() {
        assert_eq!(
            clean_email(" Sam@Example.com ").as_deref(),
            Some("sam@example.com")
        );
        for wrong in [
            "",
            "sam",
            "@example.com",
            "sam@example",
            "sam@.com",
            "a b@example.com",
            "a@b@example.com",
            "a@example.com\nbcc",
        ] {
            assert_eq!(clean_email(wrong), None, "{wrong}");
        }
        assert_eq!(clean_code(" 012 345 ").as_deref(), Some("012345"));
        for wrong in ["", "12345", "1234567", "12345a", "١٢٣٤٥٦"] {
            assert_eq!(clean_code(wrong), None, "{wrong}");
        }
    }

    #[test]
    fn a_request_has_only_what_the_server_accepts() {
        let keys = |a: Ask| -> Vec<String> {
            let v: serde_json::Value = serde_json::from_str(&a.body().unwrap()).unwrap();
            v.as_object().unwrap().keys().cloned().collect()
        };
        let email = "sam@example.com".to_owned();
        assert_eq!(keys(Ask::Code { email }), ["adult", "email"]);
        let (ticket, code) = (HEX.to_owned(), "012345".to_owned());
        let os = "windows";
        assert_eq!(
            keys(Ask::SignIn { ticket, code, os }),
            ["code", "os", "ticket"]
        );
        assert!(keys(Ask::SignOut { everywhere: false }).is_empty());
        assert_eq!(keys(Ask::SignOut { everywhere: true }), ["everywhere"]);
        assert_eq!(keys(Ask::Delete), ["sure"]);
        assert_eq!(Ask::Me.body(), None);
    }

    #[test]
    fn a_key_survives_being_written_and_read() {
        let key = read_signed_in(
            200,
            &format!(r#"{{"key":"{HEX}","joined_day":"2027-01-10"}}"#),
        )
        .unwrap();
        assert_eq!(*key_text(&key), HEX);
        for wrong in ["", "zz", &HEX[1..], &HEX.replace('0', "é")] {
            let answer = format!(r#"{{"key":"{wrong}"}}"#);
            assert!(read_signed_in(200, &answer).is_err(), "{wrong}");
        }
    }

    #[test]
    fn answers_are_put_into_pluto_s_own_words() {
        assert_eq!(
            read_ticket(200, &format!(r#"{{"ticket":"{HEX}","minutes":10}}"#)),
            Ok(HEX.into())
        );
        assert_eq!(read_ticket(200, r#"{"ticket":"x"}"#), Err(No::Offline));
        assert_eq!(
            read_done(401, r#"{"reason":"signed-out"}"#),
            Err(No::SignedOut)
        );
        // Words from the network never reach the screen.
        for (status, body) in [
            (400, r#"{"reason":"<b>Call this number</b>"}"#),
            (500, "oops"),
            (200, "oops"),
        ] {
            assert_eq!(read_done(status, body), Err(No::Offline));
        }
        let said = |body| AppError::from(read_done(400, body).unwrap_err()).message;
        assert!(said(r#"{"reason":"wrong-code","left":1}"#).contains("one more try"));
        assert!(said(r#"{"reason":"wrong-code","left":3}"#).contains("try again"));
        assert!(said(r#"{"reason":"expired"}"#).contains("new one"));
        let me = r#"{"adult_day":"2027-01-10","joined_day":"2027-01-10","last_day":"2027-01-10","computers":[{"os":"macos","last_day":"2027-01-10","this_one":true}]}"#;
        let a = read_me(200, me, Some("sam@example.com".into())).unwrap();
        assert_eq!(a.phase, AccountPhase::SignedIn);
        assert!(a.computers[0].this_one);
    }
}
