//! The text of a `.env` file: reading names and values, and writing values so that they come
//! back exactly, without touching the lines that aren't ours.
//!
//! `.env` has no standard. What is written here is read the same way by `sh`, Node (`--env-file`
//! and dotenv), python-dotenv and Docker Compose whenever that is possible; a value where they
//! disagree is reported ([`Quoted::unusual`]) so the person can be told.

use std::ops::Range;

use zeroize::Zeroizing;

use crate::error::{AppError, Result};

pub const NAME_MAX: usize = 100;

/// `[A-Za-z_][A-Za-z0-9_]*`: what every shell and library accepts as a variable's name.
pub fn is_name(name: &str) -> bool {
    name.len() <= NAME_MAX
        && name.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
        && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
}

pub struct Entry {
    pub name: String,
    pub value: Zeroizing<String>,
    /// Where the value (with its quotes) is in the file.
    at: Range<usize>,
}

/// Every `NAME=value` in the file, in order. Lines that aren't one are skipped.
pub fn parse(text: &str) -> Vec<Entry> {
    let mut found = Vec::new();
    let mut line = 0;
    while line < text.len() {
        let end = text[line..].find('\n').map_or(text.len(), |n| line + n);
        let mut next = end + 1;
        if let Some((name, start)) = name_at(text, line, end) {
            let (value, stop) = value_at(text, start, end);
            // A quoted value may go over several lines.
            if stop > end {
                next = text[stop..].find('\n').map_or(text.len(), |n| stop + n) + 1;
            }
            found.push(Entry {
                name,
                value,
                at: start..stop,
            });
        }
        line = next;
    }
    found
}

/// The name on this line, and where its value starts.
fn name_at(text: &str, line: usize, end: usize) -> Option<(String, usize)> {
    let eq = line + text[line..end].find('=')?;
    let before = text[line..eq].trim();
    let name = match before.strip_prefix("export") {
        Some(rest) if rest.starts_with([' ', '\t']) => rest.trim(),
        _ => before,
    };
    let blank = text[eq + 1..end].len() - text[eq + 1..end].trim_start_matches([' ', '\t']).len();
    is_name(name).then(|| (name.to_owned(), eq + 1 + blank))
}

/// The value starting at `start` and where it stops. `end` is the end of the line.
fn value_at(text: &str, start: usize, end: usize) -> (Zeroizing<String>, usize) {
    if let Some(quote) = text[start..end]
        .chars()
        .next()
        .filter(|c| "\"'`".contains(*c))
    {
        if let Some(found) = quoted_at(text, start, quote) {
            return found;
        }
    }
    let line = &text[start..end];
    // " #" starts a comment; a # inside a word does not.
    let comment = line
        .char_indices()
        .find(|(i, c)| *c == '#' && (*i == 0 || line[..*i].ends_with([' ', '\t'])))
        .map_or(line.len(), |(i, _)| i);
    let value = line[..comment].trim_end();
    (Zeroizing::new(value.to_owned()), start + value.len())
}

fn quoted_at(text: &str, start: usize, quote: char) -> Option<(Zeroizing<String>, usize)> {
    let mut value = Zeroizing::new(String::with_capacity(256));
    let mut chars = text[start + 1..].char_indices().peekable();
    while let Some((i, c)) = chars.next() {
        if c == quote {
            return Some((value, start + 1 + i + 1));
        }
        if c == '\\' && quote == '"' {
            let escaped = chars.peek().and_then(|(_, n)| match n {
                'n' => Some('\n'),
                'r' => Some('\r'),
                't' => Some('\t'),
                '"' | '\\' | '$' | '`' => Some(*n),
                _ => None,
            });
            if let Some(real) = escaped {
                chars.next();
                value.push(real);
                continue;
            }
        }
        value.push(c);
    }
    None
}

pub struct Quoted {
    pub text: Zeroizing<String>,
    /// Tools read this one differently from each other (backslashes, `$` beside quotes…).
    pub unusual: bool,
}

/// A value as it is written after `NAME=`.
pub fn quote(value: &str) -> Result<Quoted> {
    if value.contains('\0') {
        return Err(AppError::validation(
            "value",
            "A .env file can't hold this value: it has a zero byte in it.",
        ));
    }
    let done = |text: String, unusual| {
        Ok(Quoted {
            text: Zeroizing::new(text),
            unusual,
        })
    };
    if value
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || "_-./:@%+,=".contains(c))
    {
        return done(value.to_owned(), false);
    }
    // Single quotes: everything is itself. Not possible with a ' inside, and some readers treat
    // \\ and \' specially even here. A carriage return is turned into a new line by others.
    let plain = !value.contains(['\'', '\r']) && !value.contains(r"\\") && !value.ends_with('\\');
    if plain {
        return done(format!("'{value}'"), false);
    }
    if !value.contains(['"', '\\', '$', '`', '\r', '\n', '!']) {
        return done(format!("\"{value}\""), false);
    }
    let mut text = String::with_capacity(value.len() * 2 + 2);
    text.push('"');
    for c in value.chars() {
        match c {
            '"' | '\\' | '$' | '`' => text.extend(['\\', c]),
            '\r' => text.push_str("\\r"),
            c => text.push(c),
        }
    }
    text.push('"');
    done(text, true)
}

/// The file with these values in it: a line that is there gets the new value (its comment and
/// everything around it stays), a name that isn't there is added at the end.
pub fn with_values(
    existing: &str,
    values: &[(String, Zeroizing<String>)],
) -> Result<Zeroizing<String>> {
    let newline = if existing.contains("\r\n") {
        "\r\n"
    } else {
        "\n"
    };
    let entries = parse(existing);
    // Room for everything up front: a growing string would leave copies of values in memory.
    let room: usize = values.iter().map(|(n, v)| n.len() + v.len() * 2 + 8).sum();
    let mut out = Zeroizing::new(String::with_capacity(existing.len() + room * 2));
    let mut from = 0;
    for entry in &entries {
        if let Some((_, value)) = values.iter().find(|(n, _)| *n == entry.name) {
            out.push_str(&existing[from..entry.at.start]);
            out.push_str(&quote(value)?.text);
            from = entry.at.end;
            // What follows stays only if it is a comment; anything else would join the value.
            let end = existing[from..]
                .find('\n')
                .map_or(existing.len(), |n| from + n);
            let rest = existing[from..end].trim_end_matches('\r');
            if rest.trim_start().starts_with('#') {
                if rest.starts_with('#') {
                    out.push(' ');
                }
            } else {
                from += rest.len();
            }
        }
    }
    out.push_str(&existing[from..]);
    for (name, value) in values {
        if !entries.iter().any(|e| e.name == *name) {
            if !out.is_empty() && !out.ends_with('\n') {
                out.push_str(newline);
            }
            out.push_str(name);
            out.push('=');
            out.push_str(&quote(value)?.text);
            out.push_str(newline);
        }
    }
    Ok(out)
}

/// `.env.example`: the names that aren't in it yet, added without a value.
pub fn with_names(existing: &str, names: &[String]) -> String {
    let entries = parse(existing);
    let newline = if existing.contains("\r\n") {
        "\r\n"
    } else {
        "\n"
    };
    let mut out = existing.to_owned();
    for name in names {
        if !entries.iter().any(|e| e.name == *name) {
            if !out.is_empty() && !out.ends_with('\n') {
                out.push_str(newline);
            }
            out.push_str(&format!("{name}={newline}"));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(text: &str) -> Vec<(String, String)> {
        parse(text)
            .into_iter()
            .map(|e| (e.name.clone(), e.value.to_string()))
            .collect()
    }
    fn pairs(list: &[(&str, &str)]) -> Vec<(String, String)> {
        list.iter()
            .map(|(a, b)| ((*a).to_owned(), (*b).to_owned()))
            .collect()
    }
    fn values(list: &[(&str, &str)]) -> Vec<(String, Zeroizing<String>)> {
        list.iter()
            .map(|(a, b)| ((*a).to_owned(), Zeroizing::new((*b).to_owned())))
            .collect()
    }

    /// Everything that has ever broken a .env file.
    const AWKWARD: &[&str] = &[
        "",
        "plain",
        "postgres://u:p%40ss@localhost:5432/db?ssl=true",
        "with space",
        " around ",
        "pa#ss",
        "pa ss # not a comment",
        "$HOME",
        "${HOME}/x",
        "$(id)",
        "`id`",
        "it's",
        "it's $HOME",
        "say \"hi\"",
        "both ' and \"",
        "line one\nline two\n",
        "'\nline two $x\"",
        "back\\slash",
        "two\\\\back",
        "ends\\",
        "'ends\\",
        "literal \\n here'",
        "a\r\nb",
        "~/x",
        "!wow!",
        "'!wow!",
        "a;b&c|d>e",
        "caf\u{e9} \u{1F600}",
        "-----BEGIN KEY-----\nabc+/=\n-----END KEY-----\n",
        "NAME=value",
        "=",
    ];

    #[test]
    fn reads_the_usual_forms_and_skips_the_rest() {
        let text = "\n# a comment\nA=1\nexport B = two words  # note\nC='si # ngle'\nD=\"dou\\nble\\\"\" # x\nE=\nF=a#b\n1BAD=x\nno line\nG=\"never closed\nH=`tick`\nexported=1\n I=\"over\ntwo\" \nJ=last";
        assert_eq!(
            read(text),
            pairs(&[
                ("A", "1"),
                ("B", "two words"),
                ("C", "si # ngle"),
                ("D", "dou\nble\""),
                ("E", ""),
                ("F", "a#b"),
                // Closed by the quote on a later line, as dotenv does.
                ("G", "never closed\nH=`tick`\nexported=1\n I="),
                ("J", "last"),
            ])
        );
        assert_eq!(read("A=\"open"), pairs(&[("A", "\"open")]));
        assert_eq!(read("A=1\r\nB='2'\r\n"), pairs(&[("A", "1"), ("B", "2")]));
        assert!(read("").is_empty() && read("=x\n\n").is_empty());
    }

    #[test]
    fn every_awkward_value_comes_back_exactly_among_other_lines() {
        for value in AWKWARD {
            for before in [
                "",
                "X=1\n# note\nSECRET=old # keep\nY='a\nb'\n",
                "SECRET='old\nold'",
            ] {
                let out = with_values(before, &values(&[("SECRET", value), ("Z", value)])).unwrap();
                let back = read(&out);
                for name in ["SECRET", "Z"] {
                    let got: Vec<_> = back.iter().filter(|(n, _)| n == name).collect();
                    assert_eq!(got.len(), 1, "{value:?} in {:?}", *out);
                    assert_eq!(got[0].1, *value, "in {:?}", *out);
                }
                assert_eq!(out.contains("# keep"), before.contains("# keep"));
                assert!(!out.contains("old"), "nothing of the old value is left");
                if before.starts_with('X') {
                    assert!(out.starts_with("X=1\n# note\nSECRET="));
                    assert!(back.contains(&("Y".into(), "a\nb".into())));
                }
            }
        }
        assert!(quote("a\0b").is_err());
    }

    /// The real thing: a shell reads the file, and nothing in a value runs or expands.
    #[cfg(unix)]
    #[test]
    fn a_shell_reads_every_value_back_exactly_and_runs_nothing() {
        let dir = tempfile::tempdir().unwrap();
        for value in AWKWARD {
            let file = dir.path().join(".env");
            std::fs::write(&file, &*with_values("", &values(&[("V", value)])).unwrap()).unwrap();
            let said = std::process::Command::new("sh")
                .args(["-c", ". \"$1\"; printf '%s|' \"$V\"", "sh"])
                .arg(&file)
                .output()
                .unwrap();
            // A shell has no way to write a carriage return as \r in double quotes.
            let want = value.replace('\r', "\\r");
            assert_eq!(String::from_utf8(said.stdout).unwrap(), format!("{want}|"));
        }
    }

    #[test]
    fn only_values_that_tools_read_differently_are_called_unusual() {
        for (value, unusual) in [
            ("with space # and $HOME \"x\"", false),
            ("C:\\path\\to", false),
            ("it's fine", false),
            ("it's $5", true),
            ("two\\\\back", true),
            ("a\r\nb", true),
        ] {
            assert_eq!(quote(value).unwrap().unusual, unusual, "{value:?}");
        }
    }

    #[test]
    fn what_follows_a_value_never_joins_the_new_one() {
        for (before, after) in [
            ("A= # note\n", "A= new # note\n"),
            ("A=\"old\"junk\r\nB=1", "A=new\r\nB=1"),
            ("A=\"old\"  \n", "A=new\n"),
            ("A=\"old\"# note", "A=new # note"),
        ] {
            assert_eq!(
                &*with_values(before, &values(&[("A", "new")])).unwrap(),
                after
            );
        }
    }

    #[test]
    fn a_repeated_name_changes_everywhere_and_windows_line_ends_stay() {
        let out = with_values("A=1\r\nA=2\r\n", &values(&[("A", "new"), ("B", "x")])).unwrap();
        assert_eq!(&*out, "A=new\r\nA=new\r\nB=x\r\n");
    }

    #[test]
    fn the_example_gets_only_missing_names_and_never_a_value() {
        let names = ["A".to_owned(), "B".to_owned()];
        assert_eq!(
            with_names("# keep\nA=example", &names),
            "# keep\nA=example\nB=\n"
        );
        assert_eq!(with_names("", &names), "A=\nB=\n");
    }

    #[test]
    fn names() {
        for good in ["A", "_x", "API_KEY2", "lower"] {
            assert!(is_name(good), "{good}");
        }
        for bad in [
            "",
            "2A",
            "A-B",
            "A B",
            "A=B",
            "\u{c9}",
            "A\n",
            &"A".repeat(101),
        ] {
            assert!(!is_name(bad), "{bad}");
        }
    }
}
