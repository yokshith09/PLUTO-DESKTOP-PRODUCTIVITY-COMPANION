//! Assistant spend (P5b item 8): tokens per assistant and per project, today and this week, read
//! from the assistants' own logs on this computer. Nothing is sent anywhere and nothing is kept:
//! the logs are read when the tile asks. Claude Code: `~/.claude/projects/**/*.jsonl` (one line per
//! reply with `message.usage`; a reply split over several lines is counted once by its id).
//! Codex: `~/.codex/sessions/**/*.jsonl` (`token_count` events). No money amounts: prices change
//! and differ by plan, so a wrong figure would be worse than none.

use std::collections::{BTreeMap, HashSet};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use serde::Serialize;
use serde_json::Value;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Tokens {
    pub input: u64,
    pub output: u64,
    pub cache_read: u64,
    pub cache_write: u64,
}

impl Tokens {
    fn add(&mut self, o: Tokens) {
        self.input += o.input;
        self.output += o.output;
        self.cache_read += o.cache_read;
        self.cache_write += o.cache_write;
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSpend {
    /// The folder's last part ("pluto").
    pub folder: String,
    pub today: Tokens,
    pub week: Tokens,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AssistantSpend {
    pub assistant: String,
    pub today: Tokens,
    pub week: Tokens,
    /// Biggest this week first.
    pub projects: Vec<ProjectSpend>,
}

/// One reply's use: when (ms), which folder, how many tokens.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Use {
    pub at: i64,
    pub folder: String,
    pub tokens: Tokens,
}

fn n(v: &Value, k: &str) -> u64 {
    v.get(k).and_then(Value::as_u64).unwrap_or(0)
}

fn ms(ts: &str) -> Option<i64> {
    chrono::DateTime::parse_from_rfc3339(ts)
        .ok()
        .map(|t| t.timestamp_millis())
}

fn last_part(path: &str) -> String {
    path.trim_end_matches(['/', '\\'])
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or("")
        .to_owned()
}

/// A Claude Code log line, if it is a reply with usage not counted yet (`seen` holds reply ids).
pub fn claude_line(line: &str, seen: &mut HashSet<String>) -> Option<Use> {
    if !line.contains("\"usage\"") {
        return None;
    }
    let v: Value = serde_json::from_str(line).ok()?;
    let msg = v.get("message")?;
    let usage = msg.get("usage")?;
    let id = msg
        .get("id")
        .or_else(|| v.get("requestId"))
        .and_then(Value::as_str)
        .unwrap_or_default();
    if !id.is_empty() && !seen.insert(id.to_owned()) {
        return None;
    }
    Some(Use {
        at: ms(v.get("timestamp")?.as_str()?)?,
        folder: last_part(v.get("cwd").and_then(Value::as_str).unwrap_or("")),
        tokens: Tokens {
            input: n(usage, "input_tokens"),
            output: n(usage, "output_tokens"),
            cache_read: n(usage, "cache_read_input_tokens"),
            cache_write: n(usage, "cache_creation_input_tokens"),
        },
    })
}

/// A Codex log line: `session_meta` gives the folder (kept in `cwd`), `token_count` one turn's use.
pub fn codex_line(line: &str, cwd: &mut String) -> Option<Use> {
    let v: Value = serde_json::from_str(line).ok()?;
    let payload = v.get("payload")?;
    if v.get("type").and_then(Value::as_str) == Some("session_meta") {
        if let Some(c) = payload.get("cwd").and_then(Value::as_str) {
            *cwd = last_part(c);
        }
        return None;
    }
    if payload.get("type").and_then(Value::as_str) != Some("token_count") {
        return None;
    }
    let last = payload.get("info")?.get("last_token_usage")?;
    let cached = n(last, "cached_input_tokens");
    Some(Use {
        at: ms(v.get("timestamp")?.as_str()?)?,
        folder: cwd.clone(),
        tokens: Tokens {
            input: n(last, "input_tokens").saturating_sub(cached),
            output: n(last, "output_tokens"),
            cache_read: cached,
            cache_write: 0,
        },
    })
}

/// Adds uses up into today and this week, per project.
pub fn total(assistant: &str, uses: &[Use], day_start: i64, week_start: i64) -> AssistantSpend {
    let mut out = AssistantSpend {
        assistant: assistant.to_owned(),
        ..Default::default()
    };
    let mut by: BTreeMap<String, ProjectSpend> = BTreeMap::new();
    for u in uses.iter().filter(|u| u.at >= week_start) {
        let p = by.entry(u.folder.clone()).or_insert_with(|| ProjectSpend {
            folder: u.folder.clone(),
            ..Default::default()
        });
        out.week.add(u.tokens);
        p.week.add(u.tokens);
        if u.at >= day_start {
            out.today.add(u.tokens);
            p.today.add(u.tokens);
        }
    }
    let size = |t: &Tokens| t.input + t.output + t.cache_write;
    out.projects = by.into_values().collect();
    out.projects
        .sort_by_key(|p| std::cmp::Reverse(size(&p.week)));
    out
}

/// `.jsonl` files under `dir` changed in the last eight days.
fn recent_logs(dir: &Path) -> Vec<PathBuf> {
    let cutoff = SystemTime::now() - Duration::from_secs(8 * 24 * 3600);
    let mut out = Vec::new();
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&d) else {
            continue;
        };
        for e in entries.flatten() {
            let p = e.path();
            let Ok(meta) = e.metadata() else { continue };
            if meta.is_dir() {
                stack.push(p);
            } else if p.extension().is_some_and(|x| x == "jsonl")
                && meta.modified().is_ok_and(|m| m >= cutoff)
            {
                out.push(p);
            }
        }
    }
    out
}

fn lines(path: &Path) -> impl Iterator<Item = String> {
    std::fs::File::open(path)
        .ok()
        .into_iter()
        .flat_map(|f| BufReader::new(f).lines().map_while(Result::ok))
}

/// Everything found under `home`; assistants with no logs are left out.
pub fn read(home: &Path, day_start: i64, week_start: i64) -> Vec<AssistantSpend> {
    let mut out = Vec::new();
    let claude = home.join(".claude").join("projects");
    if claude.is_dir() {
        let mut seen = HashSet::new();
        let uses: Vec<Use> = recent_logs(&claude)
            .iter()
            .flat_map(|p| {
                lines(p)
                    .filter_map(|l| claude_line(&l, &mut seen))
                    .collect::<Vec<_>>()
            })
            .collect();
        out.push(total("Claude Code", &uses, day_start, week_start));
    }
    let codex = home.join(".codex").join("sessions");
    if codex.is_dir() {
        let uses: Vec<Use> = recent_logs(&codex)
            .iter()
            .flat_map(|p| {
                let mut cwd = String::new();
                lines(p)
                    .filter_map(|l| codex_line(&l, &mut cwd))
                    .collect::<Vec<_>>()
            })
            .collect();
        out.push(total("Codex", &uses, day_start, week_start));
    }
    out
}

#[tauri::command]
pub async fn assistant_spend(
    day_start: i64,
    week_start: i64,
) -> pluto_core::error::Result<Vec<AssistantSpend>> {
    let Some(home) = std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }) else {
        return Ok(Vec::new());
    };
    let home = PathBuf::from(home);
    Ok(
        tauri::async_runtime::spawn_blocking(move || read(&home, day_start, week_start))
            .await
            .unwrap_or_default(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: i64 = 1_764_806_400_000; // 2025-12-04T00:00:00Z

    fn claude(id: &str, ts: &str, cwd: &str, input: u64, output: u64) -> String {
        serde_json::json!({ "type": "assistant", "timestamp": ts, "cwd": cwd,
            "message": { "id": id, "usage": { "input_tokens": input, "output_tokens": output,
              "cache_read_input_tokens": 100, "cache_creation_input_tokens": 10 } } })
        .to_string()
    }

    #[test]
    fn claude_counts_a_reply_once_and_reads_the_folder() {
        let mut seen = HashSet::new();
        let a = claude("m1", "2025-12-04T10:00:00Z", "/home/me/pluto", 5, 50);
        let u = claude_line(&a, &mut seen).expect("a use");
        assert_eq!(u.folder, "pluto");
        assert_eq!(
            u.tokens,
            Tokens {
                input: 5,
                output: 50,
                cache_read: 100,
                cache_write: 10
            }
        );
        assert!(
            claude_line(&a, &mut seen).is_none(),
            "same reply split over lines"
        );
        assert!(claude_line(r#"{"type":"user"}"#, &mut seen).is_none());
        assert_eq!(
            claude_line(&claude("m2", "x", "C:\\work\\site\\", 1, 1), &mut seen),
            None
        );
        let w = claude("m3", "2025-12-04T10:00:00Z", "C:\\work\\site\\", 1, 1);
        assert_eq!(
            claude_line(&w, &mut seen).map(|u| u.folder),
            Some("site".to_owned())
        );
    }

    #[test]
    fn codex_reads_turns_and_the_session_folder() {
        let mut cwd = String::new();
        assert!(codex_line(r#"{"type":"session_meta","timestamp":"2025-12-04T09:00:00Z","payload":{"cwd":"/src/api"}}"#, &mut cwd).is_none());
        let u = codex_line(r#"{"type":"event_msg","timestamp":"2025-12-04T09:01:00Z","payload":{"type":"token_count","info":{"last_token_usage":{"input_tokens":1000,"cached_input_tokens":800,"output_tokens":40}}}}"#, &mut cwd).expect("a use");
        assert_eq!(u.folder, "api");
        assert_eq!(
            u.tokens,
            Tokens {
                input: 200,
                output: 40,
                cache_read: 800,
                cache_write: 0
            }
        );
        assert!(codex_line(
            r#"{"type":"event_msg","payload":{"type":"token_count","info":null}}"#,
            &mut cwd
        )
        .is_none());
    }

    #[test]
    fn totals_today_and_week_by_project_biggest_first() {
        let t = |i| Tokens {
            input: i,
            ..Default::default()
        };
        let uses = [
            Use {
                at: DAY + 1,
                folder: "a".into(),
                tokens: t(5),
            },
            Use {
                at: DAY - 1,
                folder: "b".into(),
                tokens: t(50),
            },
            Use {
                at: DAY - 10 * 86_400_000,
                folder: "c".into(),
                tokens: t(999),
            },
        ];
        let s = total("Claude Code", &uses, DAY, DAY - 3 * 86_400_000);
        assert_eq!(s.today.input, 5);
        assert_eq!(s.week.input, 55);
        assert_eq!(
            s.projects
                .iter()
                .map(|p| p.folder.as_str())
                .collect::<Vec<_>>(),
            ["b", "a"]
        );
    }

    #[test]
    fn reads_a_home_folder() {
        let dir = std::env::temp_dir().join(format!("pluto-spend-{}", std::process::id()));
        let logs = dir.join(".claude/projects/x");
        std::fs::create_dir_all(&logs).unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        std::fs::write(
            logs.join("s.jsonl"),
            format!(
                "{}\n{}\n",
                claude("m1", &now, "/p/pluto", 3, 4),
                claude("m1", &now, "/p/pluto", 3, 4)
            ),
        )
        .unwrap();
        let got = read(&dir, 0, 0);
        std::fs::remove_dir_all(&dir).ok();
        assert_eq!(got.len(), 1);
        assert_eq!(got[0].week.output, 4);
    }
}
