//! Approve an assistant's command from the pet (P5b item 9; design APPROVE_FROM_PET_DESIGN.md,
//! owner-approved 2026-12-04).
//!
//! Claude Code's `PermissionRequest` hook runs `Pluto --approve`, which sends the request to the
//! running Pluto over the private pipe and waits. The pet shows the exact command with three
//! buttons. The one rule: **only an exact "Allow once" press ever allows.** A timeout, an error,
//! a closed Pluto, an unknown answer or the switch being off all become [`Decision::Ask`], which
//! prints nothing, so Claude Code asks in the terminal as it always did.
//!
//! Wire format: `PLUTO1A <token> <assistant id> <body length> [w=<window>]\n` then the body,
//! UTF-8 JSON `{"tool": .., "command": .., "folder": ..}`, at most [`BODY_MAX`] bytes. The answer
//! is one line: `allow`, `deny` or `ask`.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const APPROVE_HELLO: &str = "PLUTO1A";
/// The longest request body accepted.
pub const BODY_MAX: usize = 16 * 1024;
/// How long the pet waits for a press. Claude Code's hook is given 60 s; this leaves room.
pub const ANSWER_WAIT: Duration = Duration::from_secs(55);
/// How long the hook waits for Pluto in all.
pub const HOOK_WAIT: Duration = Duration::from_secs(58);
/// The longest command shown; the rest is counted, never silently cut.
pub const SHOW_MAX: usize = 4000;

pub const ALLOW: &str = "Allow once";
pub const DENY: &str = "Deny";
pub const IN_TERMINAL: &str = "Ask in the terminal";
pub const OPTIONS: [&str; 3] = [ALLOW, DENY, IN_TERMINAL];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Decision {
    Allow,
    Deny,
    /// Leave it to the assistant's own prompt.
    Ask,
}

impl Decision {
    pub fn word(self) -> &'static str {
        match self {
            Decision::Allow => "allow",
            Decision::Deny => "deny",
            Decision::Ask => "ask",
        }
    }
    /// From the answer line; anything unexpected is `Ask`.
    pub fn from_word(w: &str) -> Self {
        match w.trim() {
            "allow" => Decision::Allow,
            "deny" => Decision::Deny,
            _ => Decision::Ask,
        }
    }
}

/// The pressed button to a decision: only the exact Allow and Deny labels count.
pub fn decide(answer: Option<&str>) -> Decision {
    match answer {
        Some(ALLOW) => Decision::Allow,
        Some(DENY) => Decision::Deny,
        _ => Decision::Ask,
    }
}

/// What the request asks, as the hook sends it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Request {
    /// "Bash", "Edit", "WebFetch" …
    pub tool: String,
    /// The exact command, file or address.
    pub command: String,
    /// The chat's folder ("pluto").
    pub folder: String,
    /// The chat's log file, so the card goes away when you answer in the chat instead.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub log: Option<std::path::PathBuf>,
}

fn s<'a>(v: &'a Value, k: &str) -> Option<&'a str> {
    v.get(k).and_then(Value::as_str)
}

/// A Claude Code `PermissionRequest` hook input to a request; `None` when it isn't one.
pub fn from_hook(input: &str) -> Option<Request> {
    let v: Value = serde_json::from_str(input).ok()?;
    let tool = s(&v, "tool_name")?.to_owned();
    let ti = v.get("tool_input").cloned().unwrap_or(Value::Null);
    let command = match tool.as_str() {
        "Bash" | "PowerShell" => s(&ti, "command").map(str::to_owned),
        "Edit" | "MultiEdit" | "Write" | "Read" | "NotebookEdit" => s(&ti, "file_path")
            .or_else(|| s(&ti, "notebook_path"))
            .map(|p| format!("{} {p}", tool.to_lowercase())),
        "WebFetch" => s(&ti, "url").map(|u| format!("fetch {u}")),
        _ => None,
    }
    .unwrap_or_else(|| format!("{tool} {ti}"));
    let folder = s(&v, "cwd")
        .and_then(|c| c.trim_end_matches(['/', '\\']).rsplit(['/', '\\']).next())
        .unwrap_or("")
        .to_owned();
    Some(Request {
        tool,
        command,
        folder,
        log: s(&v, "transcript_path").map(Into::into),
    })
}

/// Text made safe to show: control and invisible characters (bidi overrides, zero-width
/// characters) appear as `⟨U+XXXX⟩` instead of hiding or reordering what you read; line breaks and
/// tabs stay. Over [`SHOW_MAX`] characters, the rest is counted.
pub fn visible(text: &str) -> String {
    let mut out = String::new();
    let total = text.chars().count();
    for (count, c) in text.chars().enumerate() {
        if count >= SHOW_MAX {
            out.push_str(&format!("\n… and {} more characters", total - count));
            break;
        }
        let hidden = (c.is_control() && c != '\n' && c != '\t')
            || matches!(c as u32, 0x200B..=0x200F | 0x202A..=0x202E | 0x2060..=0x2064 | 0x2066..=0x2069 | 0xFEFF | 0x00AD | 0x034F | 0x061C | 0x180E);
        if hidden {
            out.push_str(&format!("⟨U+{:04X}⟩", c as u32));
        } else {
            out.push(c);
        }
    }
    out
}

/// The tool name as shown: letters, digits and `_ . : -`, at most 32.
pub fn tool_shown(tool: &str) -> String {
    let t: String = tool
        .rsplit("__")
        .next()
        .unwrap_or("")
        .chars()
        .filter(|c| c.is_alphanumeric() || "_.:-".contains(*c))
        .take(32)
        .collect();
    if t.is_empty() {
        "a tool".into()
    } else {
        t
    }
}

/// The header line.
pub fn line(token: &str, assistant: &str, body_len: usize, window: Option<i64>) -> String {
    let mut l = format!("{APPROVE_HELLO} {token} {assistant} {body_len}");
    if let Some(w) = window {
        l.push_str(&format!(" w={w}"));
    }
    l.push('\n');
    l
}

/// The parsed header: assistant id, body length, window.
#[derive(Debug, PartialEq, Eq)]
pub struct Header {
    pub assistant: String,
    pub len: usize,
    pub window: Option<i64>,
}

/// Checks the header line and the token (constant time).
pub fn check(line: &str, token: &str) -> Option<Header> {
    let mut p = line.trim_end_matches(['\r', '\n']).split(' ');
    let (Some(APPROVE_HELLO), Some(given), Some(id), Some(len)) =
        (p.next(), p.next(), p.next(), p.next())
    else {
        return None;
    };
    let window = match p.next() {
        None => None,
        Some(w) => Some(w.strip_prefix("w=")?.parse::<i64>().ok()?),
    };
    if p.next().is_some() || !super::link::id_is_valid(id) || token.is_empty() {
        return None;
    }
    let len: usize = len.parse().ok().filter(|n| (1..=BODY_MAX).contains(n))?;
    super::link::same_token(given, token).then(|| Header {
        assistant: id.to_owned(),
        len,
        window,
    })
}

/// What the hook prints for Claude Code; `None` (print nothing) for `Ask`.
pub fn hook_output(d: Decision) -> Option<String> {
    let decision = match d {
        Decision::Allow => serde_json::json!({ "behavior": "allow" }),
        Decision::Deny => {
            serde_json::json!({ "behavior": "deny", "message": "Denied on the Pluto pet." })
        }
        Decision::Ask => return None,
    };
    Some(
        serde_json::json!({ "hookSpecificOutput": { "hookEventName": "PermissionRequest", "decision": decision } })
            .to_string(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    const TOKEN: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    #[test]
    fn only_the_exact_allow_press_allows() {
        assert_eq!(decide(Some("Allow once")), Decision::Allow);
        assert_eq!(decide(Some("Deny")), Decision::Deny);
        for other in [
            None,
            Some("Ask in the terminal"),
            Some("allow"),
            Some("Allow"),
            Some("Allow once "),
            Some(""),
        ] {
            assert_eq!(decide(other), Decision::Ask, "{other:?}");
        }
        assert_eq!(Decision::from_word("allow\n"), Decision::Allow);
        assert_eq!(Decision::from_word("ALLOW"), Decision::Ask);
        assert_eq!(Decision::from_word(""), Decision::Ask);
    }

    #[test]
    fn ask_prints_nothing_and_the_others_print_claude_codes_answer() {
        assert_eq!(hook_output(Decision::Ask), None);
        let allow: Value = serde_json::from_str(&hook_output(Decision::Allow).unwrap()).unwrap();
        assert_eq!(
            allow["hookSpecificOutput"]["hookEventName"],
            "PermissionRequest"
        );
        assert_eq!(allow["hookSpecificOutput"]["decision"]["behavior"], "allow");
        let deny: Value = serde_json::from_str(&hook_output(Decision::Deny).unwrap()).unwrap();
        assert_eq!(deny["hookSpecificOutput"]["decision"]["behavior"], "deny");
    }

    #[test]
    fn reads_the_command_from_the_hook() {
        let r = from_hook(r#"{"cwd":"/w/pluto","tool_name":"Bash","tool_input":{"command":"git push origin main"}}"#).unwrap();
        assert_eq!(
            r,
            Request {
                tool: "Bash".into(),
                command: "git push origin main".into(),
                folder: "pluto".into(),
                log: None,
            }
        );
        let e = from_hook(r#"{"cwd":"C:\\w\\site\\","tool_name":"Edit","tool_input":{"file_path":"C:\\etc\\hosts"}}"#).unwrap();
        assert_eq!(
            (e.command.as_str(), e.folder.as_str()),
            ("edit C:\\etc\\hosts", "site")
        );
        let other =
            from_hook(r#"{"tool_name":"mcp__x__drop","tool_input":{"table":"users"}}"#).unwrap();
        assert!(
            other.command.contains("users"),
            "unknown tools show their whole input"
        );
        assert!(from_hook("not json").is_none());
        assert!(from_hook(r#"{"cwd":"/w"}"#).is_none());
    }

    #[test]
    fn hidden_characters_show_and_long_commands_are_counted() {
        assert_eq!(
            visible("rm -rf ./\u{202E}gpj.exe"),
            "rm -rf ./⟨U+202E⟩gpj.exe"
        );
        assert_eq!(
            visible("a\u{200B}b\rc\u{1b}[31m"),
            "a⟨U+200B⟩b⟨U+000D⟩c⟨U+001B⟩[31m"
        );
        assert_eq!(visible("one\ntwo\tthree"), "one\ntwo\tthree");
        let long = "x".repeat(SHOW_MAX + 7);
        assert!(visible(&long).ends_with("… and 7 more characters"));
        assert_eq!(tool_shown("mcp__srv__run<b>"), "runb");
        assert_eq!(tool_shown(""), "a tool");
    }

    #[test]
    fn the_header_needs_the_token_a_valid_id_and_a_sane_length() {
        let ok = line(TOKEN, "claude-code", 120, Some(77));
        assert_eq!(
            check(&ok, TOKEN),
            Some(Header {
                assistant: "claude-code".into(),
                len: 120,
                window: Some(77)
            })
        );
        assert_eq!(
            check(&line(TOKEN, "claude-code", 5, None), TOKEN).map(|h| h.window),
            Some(None)
        );
        assert_eq!(check(&line("wrong", "claude-code", 5, None), TOKEN), None);
        assert_eq!(
            check(&line(TOKEN, "claude-code", 5, None), ""),
            None,
            "no token, no approvals"
        );
        assert_eq!(check(&line(TOKEN, "claude-code", 0, None), TOKEN), None);
        assert_eq!(
            check(&line(TOKEN, "claude-code", BODY_MAX + 1, None), TOKEN),
            None
        );
        assert_eq!(check(&line(TOKEN, "bad id!", 5, None), TOKEN), None);
        assert_eq!(
            check(&format!("PLUTO1A {TOKEN} claude-code 5 w=1 extra\n"), TOKEN),
            None
        );
        assert_eq!(
            check(&format!("PLUTO1R {TOKEN} claude-code 5\n"), TOKEN),
            None
        );
    }
}
