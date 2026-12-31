//! Does the version found on this PC satisfy what a project asks for? Understands the everyday
//! forms (`22`, `22.x`, `>=22`, `^20.1`, `~3.10`, `>=18 <21`, `18 || 20`, `~=3.10`). Anything it
//! doesn't understand is "can't tell", never a wrong yes or no.

type Version = [u64; 3];

/// The first version number in a program's own words: "go version go1.22.1 linux" → "1.22.1".
pub fn find_version(output: &str) -> Option<String> {
    let mut plain: Option<&str> = None;
    for piece in output.split(|c: char| !(c.is_ascii_digit() || c == '.')) {
        let piece = piece.trim_matches('.');
        if !piece.starts_with(|c: char| c.is_ascii_digit()) || piece.len() > 30 {
            continue;
        }
        if piece.contains('.') {
            let parts: Vec<&str> = piece.split('.').take(3).collect();
            if parts.iter().all(|p| p.parse::<u64>().is_ok()) {
                return Some(parts.join("."));
            }
        } else if plain.is_none() && piece.parse::<u64>().is_ok() {
            plain = Some(piece);
        }
    }
    plain.map(str::to_owned)
}

/// `22` → ([22, 0, 0], 1); `3.10.x` → ([3, 10, 0], 2). `None` for anything else.
fn partial(text: &str) -> Option<(Version, usize)> {
    let text = text.strip_prefix(['v', 'V']).unwrap_or(text);
    // A build or pre-release tag says nothing we compare ("1.2.3+sha", "1.2.3-rc1").
    let text = text.split(['-', '+']).next()?;
    let mut version = [0; 3];
    let mut known = 0;
    for (i, part) in text.split('.').enumerate() {
        if i >= 3 {
            return None;
        }
        if matches!(part, "x" | "X" | "*") {
            break;
        }
        version[i] = part.parse().ok()?;
        known = i + 1;
    }
    (known > 0).then_some((version, known))
}

/// The first version after everything the partial version covers: `22` → 23.0.0, `3.10` → 3.11.0.
fn after((mut v, known): (Version, usize)) -> Option<Version> {
    v[known - 1] = v[known - 1].checked_add(1)?;
    v[known..].fill(0);
    Some(v)
}

fn one(found: Version, rule: &str) -> Option<bool> {
    for (op, inclusive_after) in [(">=", false), ("<=", true)] {
        if let Some(rest) = rule.strip_prefix(op) {
            let p = partial(rest)?;
            return Some(if inclusive_after {
                found < after(p)?
            } else {
                found >= p.0
            });
        }
    }
    if let Some(rest) = rule.strip_prefix('>') {
        return Some(found >= after(partial(rest)?)?);
    }
    if let Some(rest) = rule.strip_prefix('<') {
        return Some(found < partial(rest)?.0);
    }
    if let Some(rest) = rule.strip_prefix('^') {
        let (v, known) = partial(rest)?;
        // Up to the first number that isn't zero: ^1.2 < 2, ^0.3 < 0.4.
        let lead = v[..known].iter().position(|n| *n > 0).unwrap_or(known - 1);
        return Some(found >= v && found < after((v, lead + 1))?);
    }
    if let Some(rest) = rule.strip_prefix("~=") {
        let (v, known) = partial(rest)?;
        if known < 2 {
            return None;
        }
        return Some(found >= v && found < after((v, known - 1))?);
    }
    if let Some(rest) = rule.strip_prefix('~') {
        let (v, known) = partial(rest)?;
        return Some(found >= v && found < after((v, known.min(2)))?);
    }
    let p = partial(rule.trim_start_matches('='))?;
    Some(found >= p.0 && found < after(p)?)
}

/// `Some(true)`: fine. `Some(false)`: another version is needed. `None`: can't tell.
pub fn satisfies(found: &str, want: &str) -> Option<bool> {
    let (found, _) = partial(found)?;
    if want.trim().is_empty() {
        return Some(true);
    }
    let mut any = false;
    for alternative in want.split("||") {
        // ">= 22" is one rule, not two.
        let mut text = alternative.replace(',', " ");
        for op in ["=", ">", "<", "^", "~"] {
            while text.contains(&format!("{op} ")) {
                text = text.replace(&format!("{op} "), op);
            }
        }
        let mut all = true;
        let mut rules = 0;
        for rule in text.split_whitespace() {
            all &= one(found, rule)?;
            rules += 1;
        }
        if rules == 0 {
            return None;
        }
        any |= all;
    }
    Some(any)
}

/// What a project file says it needs, if it is made only of version characters; else nothing. It
/// is shown on screen, so nothing else from the file gets through.
pub fn clean_want(text: &str) -> Option<String> {
    let text = text.trim();
    let fits = !text.is_empty()
        && text.len() <= 40
        && text.starts_with(|c: char| c.is_ascii_digit() || "<>=^~v".contains(c))
        && text
            .chars()
            .all(|c| c.is_ascii_digit() || "<>=^~|.,* xXv".contains(c));
    fits.then(|| text.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_version_in_what_each_program_prints() {
        for (said, version) in [
            ("v22.3.0\n", "22.3.0"),
            ("git version 2.43.0.windows.1", "2.43.0"),
            ("Python 3.12.1", "3.12.1"),
            ("rustc 1.97.0 (abc123 2026-01-01)", "1.97.0"),
            ("go version go1.22.1 linux/amd64", "1.22.1"),
            ("openjdk version \"21.0.1\" 2023-10-17", "21.0.1"),
            ("openjdk 21 2023-09-19", "21"),
            ("Docker version 27.1.1, build 6312585", "27.1.1"),
        ] {
            assert_eq!(find_version(said).as_deref(), Some(version), "{said}");
        }
        assert_eq!(find_version("command not found"), None);
        assert_eq!(find_version("... ."), None);
    }

    #[test]
    fn everyday_ranges() {
        for (found, want, answer) in [
            ("22.3.0", ">=22", Some(true)),
            ("20.9.0", ">= 22", Some(false)),
            ("20.9.0", "22", Some(false)),
            ("22.9.0", "v22", Some(true)),
            ("22.9.1", "22.x", Some(true)),
            ("20.11.0", "^20.1.0", Some(true)),
            ("21.0.0", "^20.1.0", Some(false)),
            ("0.4.0", "^0.3", Some(false)),
            ("3.10.9", "~3.10", Some(true)),
            ("3.11.0", "~3.10", Some(false)),
            ("3.12.0", "~=3.10", Some(true)),
            ("4.0.0", "~=3.10", Some(false)),
            ("18.2.0", ">=18 <21", Some(true)),
            ("21.0.0", ">=18, <21", Some(false)),
            ("20.0.0", "18 || 20", Some(true)),
            ("23.0.0", ">22", Some(true)),
            ("22.5.0", ">22", Some(false)),
            ("22.5.0", "<=22", Some(true)),
            ("10.28.0", "", Some(true)),
            ("10.28.0", "lts/*", None),
            ("10.28.0", "18 - 20", None),
            ("10.28.0", "!=10", None),
            ("oops", ">=1", None),
            ("1.0.0", ">=18446744073709551615", Some(false)),
            ("1.0.0", ">18446744073709551615", None),
        ] {
            assert_eq!(satisfies(found, want), answer, "{found} against {want:?}");
        }
    }

    #[test]
    fn only_version_characters_come_out_of_a_project_file() {
        assert_eq!(clean_want(" >=22 ").as_deref(), Some(">=22"));
        for bad in ["", "lts/*", "22; rm -rf ~", "$(whoami)", &"2".repeat(41)] {
            assert_eq!(clean_want(bad), None, "{bad}");
        }
    }
}
