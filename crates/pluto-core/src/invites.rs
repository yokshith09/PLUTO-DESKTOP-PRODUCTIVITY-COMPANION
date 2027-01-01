//! Invite a friend, the app's side (FR-122, ON-0 in `ONLINE_PLAN.md`): what is asked of Pluto's
//! server and how its answer is read. The server decides everything (`server/src/referral.ts`);
//! the request itself is made in the shell, core stays network-free.
//!
//! What is sent, and only after the person opens "Invite a friend": the random install number
//! with its token (the ones the daily count uses, see `count.rs`), and the friend's code or the
//! character that was chosen. Cosmetic only: no feature is ever behind this.

use serde::{Deserialize, Serialize};

use crate::count::CountState;
use crate::error::AppError;
use crate::pets::PetPack;

/// The characters invites unlock. The same list as the server's; a test compares them.
pub const UNLOCKABLE: [&str; 9] = [
    "linklings",
    "patch",
    "glitchbit",
    "scrib",
    "zip",
    "puddle",
    "mushi",
    "jelli",
    "astro",
];

/// Where the unlocked characters are remembered, so they stay without a connection and come back
/// with a backup.
pub const PREF: &str = "invites.unlocked";

/// The letters of a code: no I, O, 0 or 1, which look alike.
const LETTERS: &str = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/// A code as typed: any case, with or without the dash and spaces.
pub fn clean_code(raw: &str) -> Option<String> {
    let code: String = raw
        .chars()
        .filter(|c| !c.is_whitespace() && *c != '-')
        .map(|c| c.to_ascii_uppercase())
        .collect();
    (code.len() == 8 && code.chars().all(|c| LETTERS.contains(c))).then_some(code)
}

/// What to ask the server.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Ask {
    /// My code, my friends, my characters.
    Status,
    /// A friend invited me, with this code.
    Redeem(String),
    /// Spend one credit on this character.
    Claim(String),
}

impl Ask {
    pub fn path(&self) -> &'static str {
        match self {
            Self::Status => "/v1/referral/status",
            Self::Redeem(_) => "/v1/referral/redeem",
            Self::Claim(_) => "/v1/referral/claim",
        }
    }

    /// Exactly the fields the server accepts. `None` until this install has its token.
    pub fn body(&self, state: &CountState) -> Option<String> {
        let mut o = serde_json::Map::new();
        o.insert("install_id".into(), state.install_id.clone().into());
        o.insert("token".into(), state.token.clone()?.into());
        match self {
            Self::Status => {}
            Self::Redeem(code) => {
                o.insert("code".into(), code.clone().into());
            }
            Self::Claim(item) => {
                o.insert("item".into(), item.clone().into());
            }
        }
        Some(serde_json::Value::Object(o).to_string())
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct InviteFriends {
    /// Used my code, but haven't had Pluto open on enough days yet.
    pub waiting: u32,
    /// Really use Pluto: these count.
    pub active: u32,
}

/// Whether this install came through a friend's code.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum Invited {
    No,
    /// The code is in; the character comes after a few days of use.
    Waiting,
    Active,
}

/// The server's answer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct InviteStatus {
    pub code: String,
    pub friends: InviteFriends,
    /// How many active friends one character takes.
    pub friends_per_reward: u32,
    pub invited: Invited,
    /// Characters that can be chosen now.
    pub credits: u32,
    pub unlocked: Vec<String>,
}

/// How things stand with the server.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum InvitePhase {
    /// Not asked yet: nothing has been sent.
    NotAsked,
    /// Answered.
    Open,
    /// The server doesn't know invites yet.
    NotOpen,
    /// This install has not been counted yet, so the server doesn't know it. Within the hour.
    NotReady,
    /// No connection, or the server is in trouble.
    Offline,
    /// A build that never talks to the server (made from the source).
    Off,
}

/// One of the characters, and whether it is yours.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct InviteCharacter {
    pub pack: PetPack,
    pub unlocked: bool,
}

/// Everything the page shows.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Invites {
    pub phase: InvitePhase,
    #[cfg_attr(feature = "ts", ts(optional = nullable))]
    pub status: Option<InviteStatus>,
    pub characters: Vec<InviteCharacter>,
}

/// The server's answer, reduced to what the app does next.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Reply {
    Status(InviteStatus),
    /// It said no, for a reason the person can understand.
    No(&'static str),
    /// It can't say anything now.
    Phase(InvitePhase),
}

/// Keeps only known characters, each once.
pub fn known(ids: impl IntoIterator<Item = String>) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for id in ids {
        if UNLOCKABLE.contains(&id.as_str()) && !out.contains(&id) {
            out.push(id);
        }
    }
    out
}

/// Reads the server's status and body. Its own words are never shown: the reasons it gives are
/// put into words here, so nothing from the network ends up on the screen as text.
pub fn read_reply(status: u16, body: &str) -> Reply {
    if status == 200 {
        return match serde_json::from_str::<InviteStatus>(body) {
            Ok(mut s) if clean_code(&s.code).as_deref() == Some(s.code.as_str()) => {
                s.unlocked = known(s.unlocked);
                s.friends_per_reward = s.friends_per_reward.clamp(1, 99);
                Reply::Status(s)
            }
            _ => Reply::Phase(InvitePhase::Offline),
        };
    }
    let reason = serde_json::from_str::<serde_json::Value>(body)
        .ok()
        .and_then(|v| Some(v.get("reason")?.as_str()?.to_owned()));
    match (status, reason.as_deref()) {
        (_, Some("unknown-code")) => {
            Reply::No("That code doesn't exist. Check it with your friend.")
        }
        (_, Some("own-code")) => Reply::No("That is your own code. Send it to a friend."),
        (_, Some("already-invited")) => Reply::No("You already used a friend's code."),
        (_, Some("not-new")) => {
            Reply::No("A friend's code only works in the first 14 days after installing Pluto.")
        }
        (_, Some("each-other")) => {
            Reply::No("You invited this friend, so their code can't invite you.")
        }
        (_, Some("code-busy")) => Reply::No("That code was used a lot today. Try again tomorrow."),
        (_, Some("slow-down")) => Reply::No("Too many tries today. Try again tomorrow."),
        (_, Some("no-credit")) => Reply::No("You have no character to choose yet."),
        (_, Some("unknown-item")) => Reply::No("That character can't be unlocked."),
        (_, Some(_)) => Reply::No("The server said no to that."),
        // The server from before invites doesn't know the address, or isn't set up.
        (404 | 503, None) => Reply::Phase(InvitePhase::NotOpen),
        // It doesn't know this install or its token; the daily count says hello again by itself.
        (403 | 409, None) => Reply::Phase(InvitePhase::NotReady),
        _ => Reply::Phase(InvitePhase::Offline),
    }
}

/// Why an action (not a look) could not be done.
pub fn cant(phase: InvitePhase) -> AppError {
    AppError::validation(
        "invites",
        match phase {
            InvitePhase::NotOpen => "Invites aren't open yet.",
            InvitePhase::NotReady => "Pluto's server doesn't know this computer yet. Leave Pluto open for a while and try again.",
            InvitePhase::Off => "This Pluto was built without the address of Pluto's server.",
            _ => "Couldn't reach Pluto's server. Check your connection and try again.",
        },
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    const TOKEN: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const ANSWER: &str = r#"{"code":"ABCD2345","friends":{"waiting":1,"active":2},"friends_per_reward":2,"invited":"waiting","credits":1,"unlocked":["patch"]}"#;

    #[test]
    fn a_code_is_read_however_it_is_typed() {
        assert_eq!(clean_code(" abcd-2345 ").as_deref(), Some("ABCD2345"));
        assert_eq!(clean_code("ABCD 2345").as_deref(), Some("ABCD2345"));
        for wrong in [
            "",
            "ABCD234",
            "ABCD23456",
            "ABCD234O",
            "ABCD2341",
            "ABCD234é",
        ] {
            assert_eq!(clean_code(wrong), None, "{wrong}");
        }
    }

    #[test]
    fn a_request_has_only_what_the_server_accepts_and_needs_the_token() {
        let mut s = CountState::new();
        assert_eq!(Ask::Status.body(&s), None, "nothing without a token");
        s.token = Some(TOKEN.into());
        let keys = |a: Ask| -> Vec<String> {
            let v: serde_json::Value = serde_json::from_str(&a.body(&s).unwrap()).unwrap();
            let mut k: Vec<_> = v.as_object().unwrap().keys().cloned().collect();
            k.sort();
            k
        };
        assert_eq!(keys(Ask::Status), ["install_id", "token"]);
        assert_eq!(
            keys(Ask::Redeem("ABCD2345".into())),
            ["code", "install_id", "token"]
        );
        assert_eq!(
            keys(Ask::Claim("patch".into())),
            ["install_id", "item", "token"]
        );
    }

    #[test]
    fn a_good_answer_is_read() {
        let Reply::Status(s) = read_reply(200, ANSWER) else {
            panic!("not read");
        };
        assert_eq!(s.code, "ABCD2345");
        assert_eq!((s.friends.waiting, s.friends.active), (1, 2));
        assert_eq!(s.invited, Invited::Waiting);
        assert_eq!(s.unlocked, ["patch"]);
    }

    #[test]
    fn an_odd_answer_is_never_trusted() {
        for body in [
            "",
            "{}",
            "<html>",
            &ANSWER.replace("ABCD2345", "<b>hi</b>"),
            &ANSWER.replace("\"credits\":1", "\"credits\":-1"),
        ] {
            assert_eq!(
                read_reply(200, body),
                Reply::Phase(InvitePhase::Offline),
                "{body}"
            );
        }
        let Reply::Status(s) = read_reply(
            200,
            &ANSWER.replace(r#"["patch"]"#, r#"["patch","../x","patch","bolt"]"#),
        ) else {
            panic!("not read");
        };
        assert_eq!(s.unlocked, ["patch"], "only the nine, each once");
    }

    #[test]
    fn a_no_is_put_into_words_here_and_trouble_is_not_a_no() {
        let no = |r: &str| {
            read_reply(
                409,
                &format!(r#"{{"reason":"{r}","error":"from the network"}}"#),
            )
        };
        for r in [
            "unknown-code",
            "own-code",
            "already-invited",
            "not-new",
            "each-other",
            "code-busy",
            "slow-down",
            "no-credit",
            "unknown-item",
            "something-new",
        ] {
            let Reply::No(text) = no(r) else {
                panic!("{r}")
            };
            assert!(!text.contains("network"), "{r}");
        }
        for (status, body, phase) in [
            (404, r#"{"error":"Not found."}"#, InvitePhase::NotOpen),
            (503, r#"{"error":"Not set up."}"#, InvitePhase::NotOpen),
            (403, r#"{"error":"Bad token."}"#, InvitePhase::NotReady),
            (
                409,
                r#"{"error":"Say hello first."}"#,
                InvitePhase::NotReady,
            ),
            (
                500,
                r#"{"error":"Something went wrong."}"#,
                InvitePhase::Offline,
            ),
            (502, "<html>", InvitePhase::Offline),
        ] {
            assert_eq!(read_reply(status, body), Reply::Phase(phase), "{status}");
        }
    }
}
