//! Calendar from a secret iCal link (P5 item 3, FR-74). Google, Outlook and Apple Calendar each
//! give a private address that serves the calendar as an `.ics` file; the shell downloads it, and
//! this module reads it into events between two times. Read-only: Pluto never writes to a calendar.
//!
//! Covered: single events; all-day events; UTC, local ("floating") and `TZID=` times; repeating
//! events (`RRULE` with FREQ DAILY / WEEKLY / MONTHLY / YEARLY, INTERVAL, COUNT, UNTIL, BYDAY for
//! weekly, and BYMONTHDAY); cancelled occurrences (`EXDATE`, `STATUS:CANCELLED`); moved
//! occurrences (`RECURRENCE-ID`). Not covered (rare in personal calendars): BYSETPOS, monthly
//! "2nd Tuesday" rules (the first occurrence still shows), RDATE.

use chrono::{
    DateTime, Datelike, Duration, NaiveDate, NaiveDateTime, NaiveTime, TimeZone, Utc, Weekday,
};
use chrono_tz::Tz;
use serde::Serialize;

/// The setting that holds the feeds (`{ "feeds": [{ "id", "name", "url" }] }`), written by the UI.
pub const FEEDS_PREF: &str = "calendar.feeds";
/// A calendar file bigger than this is refused (a personal calendar is far smaller).
pub const MAX_BYTES: usize = 5 * 1024 * 1024;
/// Never expand more than this many occurrences of one repeating event.
const MAX_STEPS: usize = 5000;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct CalEvent {
    /// Unique for this occurrence (the event's UID plus its start).
    pub id: String,
    pub title: String,
    /// Milliseconds since 1970 (UTC).
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub start: i64,
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub end: i64,
    pub all_day: bool,
    pub location: Option<String>,
    /// A Meet, Zoom, Teams or Webex link found in the event.
    pub join_url: Option<String>,
    /// Which feed it came from (its name).
    pub calendar: String,
}

/// What the dashboard gets: the events, and any calendar that couldn't be read (named, so a
/// broken link is never silent).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct CalendarView {
    pub events: Vec<CalEvent>,
    pub problems: Vec<CalendarProblem>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct CalendarProblem {
    pub calendar: String,
    pub message: String,
}

/// This computer's time zone (for times written without one), UTC if it can't be read.
pub fn local_tz() -> Tz {
    iana_time_zone::get_timezone()
        .ok()
        .and_then(|n| n.parse().ok())
        .unwrap_or(Tz::UTC)
}

/// Whether a downloaded file is a calendar at all (a login page or an error page is not).
pub fn looks_like_calendar(text: &str) -> bool {
    text.trim_start_matches('\u{feff}')
        .trim_start()
        .to_ascii_uppercase()
        .starts_with("BEGIN:VCALENDAR")
}

/// One feed as the UI stores it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Feed {
    pub id: String,
    pub name: String,
    pub url: String,
}

/// The feeds in the stored setting; anything malformed or not https is skipped.
pub fn parse_feeds(stored: Option<&serde_json::Value>) -> Vec<Feed> {
    let Some(list) = stored
        .and_then(|v| v.get("feeds"))
        .and_then(|v| v.as_array())
    else {
        return Vec::new();
    };
    list.iter()
        .filter_map(|f| {
            let id = f.get("id")?.as_str()?.trim();
            let url = normalize_url(f.get("url")?.as_str()?)?;
            let name = f
                .get("name")
                .and_then(|n| n.as_str())
                .map(str::trim)
                .filter(|n| !n.is_empty())
                .unwrap_or("Calendar");
            (!id.is_empty()).then(|| Feed {
                id: id.to_owned(),
                name: name.to_owned(),
                url,
            })
        })
        .collect()
}

/// `webcal://…` (what calendars often show) becomes `https://…`; only https is accepted.
pub fn normalize_url(url: &str) -> Option<String> {
    let u = url.trim();
    let lower = u.to_ascii_lowercase();
    let fixed = if lower.starts_with("webcal://") {
        format!("https://{}", &u[9..])
    } else {
        u.to_owned()
    };
    (fixed.to_ascii_lowercase().starts_with("https://")
        && fixed.len() > 12
        && !fixed.contains(char::is_whitespace))
    .then_some(fixed)
}

/// Lines of the file with folded lines joined (RFC 5545 §3.1).
fn unfold(text: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for raw in text.split('\n') {
        let line = raw.strip_suffix('\r').unwrap_or(raw);
        if let Some(rest) = line.strip_prefix(' ').or_else(|| line.strip_prefix('\t')) {
            if let Some(last) = out.last_mut() {
                last.push_str(rest);
                continue;
            }
        }
        out.push(line.to_owned());
    }
    out
}

/// `NAME;PARAM=x;P2=y:value` → (NAME, [(PARAM, x)…], value).
type Params = Vec<(String, String)>;

fn split_line(line: &str) -> Option<(String, Params, String)> {
    // The value starts at the first ':' that is not inside a quoted parameter.
    let mut quoted = false;
    let mut colon = None;
    for (i, c) in line.char_indices() {
        match c {
            '"' => quoted = !quoted,
            ':' if !quoted => {
                colon = Some(i);
                break;
            }
            _ => {}
        }
    }
    let colon = colon?;
    let (head, value) = (&line[..colon], &line[colon + 1..]);
    let mut parts = head.split(';');
    let name = parts.next()?.to_ascii_uppercase();
    let params = parts
        .filter_map(|p| p.split_once('='))
        .map(|(k, v)| (k.to_ascii_uppercase(), v.trim_matches('"').to_owned()))
        .collect();
    Some((name, params, value.to_owned()))
}

fn unescape(v: &str) -> String {
    let mut out = String::with_capacity(v.len());
    let mut chars = v.chars();
    while let Some(c) = chars.next() {
        if c == '\\' {
            match chars.next() {
                Some('n' | 'N') => out.push('\n'),
                Some(other) => out.push(other),
                None => {}
            }
        } else {
            out.push(c);
        }
    }
    out
}

/// A time as written in the file, before it is placed on the timeline.
#[derive(Debug, Clone, Copy, PartialEq)]
enum When {
    Date(NaiveDate),
    Utc(NaiveDateTime),
    Zoned(NaiveDateTime, Tz),
    Floating(NaiveDateTime),
}

fn parse_when(value: &str, params: &[(String, String)], local: Tz) -> Option<When> {
    let v = value.trim();
    let is_date = params
        .iter()
        .any(|(k, val)| k == "VALUE" && val.eq_ignore_ascii_case("DATE"))
        || v.len() == 8;
    if is_date {
        return NaiveDate::parse_from_str(&v[..8.min(v.len())], "%Y%m%d")
            .ok()
            .map(When::Date);
    }
    let (body, utc) = v.strip_suffix('Z').map_or((v, false), |b| (b, true));
    let dt = NaiveDateTime::parse_from_str(body, "%Y%m%dT%H%M%S").ok()?;
    if utc {
        return Some(When::Utc(dt));
    }
    match params.iter().find(|(k, _)| k == "TZID") {
        Some((_, tz)) => Some(When::Zoned(dt, tz_by_name(tz).unwrap_or(local))),
        None => Some(When::Floating(dt)),
    }
}

/// IANA names, and the Windows names Outlook writes ("W. Europe Standard Time"…) for the common ones.
fn tz_by_name(name: &str) -> Option<Tz> {
    let n = name.trim().trim_start_matches('/');
    if let Ok(tz) = n.parse::<Tz>() {
        return Some(tz);
    }
    let iana = match n {
        "UTC" | "Coordinated Universal Time" | "GMT Standard Time" => "Europe/London",
        "India Standard Time" => "Asia/Kolkata",
        "Pacific Standard Time" => "America/Los_Angeles",
        "Mountain Standard Time" => "America/Denver",
        "Central Standard Time" => "America/Chicago",
        "Eastern Standard Time" => "America/New_York",
        "W. Europe Standard Time" => "Europe/Berlin",
        "Romance Standard Time" => "Europe/Paris",
        "Central Europe Standard Time" => "Europe/Budapest",
        "AUS Eastern Standard Time" => "Australia/Sydney",
        "Tokyo Standard Time" => "Asia/Tokyo",
        "China Standard Time" => "Asia/Shanghai",
        "Singapore Standard Time" => "Asia/Singapore",
        "Arabian Standard Time" => "Asia/Dubai",
        _ => return None,
    };
    iana.parse().ok()
}

/// The local wall-clock time a value stands for (repeats are counted in it, so a weekly 9:00
/// stays 9:00 across daylight-saving changes), and how to turn such a time into UTC.
#[derive(Clone, Copy)]
enum Frame {
    AllDay(Tz),
    Utc,
    Zone(Tz),
}

impl When {
    fn naive(self) -> NaiveDateTime {
        match self {
            When::Date(d) => d.and_time(NaiveTime::MIN),
            When::Utc(t) | When::Zoned(t, _) | When::Floating(t) => t,
        }
    }
    fn frame(self, local: Tz) -> Frame {
        match self {
            When::Date(_) => Frame::AllDay(local),
            When::Utc(_) => Frame::Utc,
            When::Zoned(_, tz) => Frame::Zone(tz),
            When::Floating(_) => Frame::Zone(local),
        }
    }
}

impl Frame {
    fn to_ms(self, t: NaiveDateTime) -> i64 {
        let zone = |tz: Tz| -> i64 {
            // A time skipped by a daylight-saving jump is taken an hour later.
            tz.from_local_datetime(&t)
                .earliest()
                .or_else(|| tz.from_local_datetime(&(t + Duration::hours(1))).earliest())
                .map_or_else(
                    || Utc.from_utc_datetime(&t).timestamp_millis(),
                    |d| d.timestamp_millis(),
                )
        };
        match self {
            Frame::Utc => Utc.from_utc_datetime(&t).timestamp_millis(),
            Frame::AllDay(tz) | Frame::Zone(tz) => zone(tz),
        }
    }
}

#[derive(Debug, Default, Clone)]
struct Raw {
    uid: String,
    summary: String,
    location: Option<String>,
    description: Option<String>,
    url: Option<String>,
    start: Option<When>,
    end: Option<When>,
    duration: Option<Duration>,
    rrule: Option<String>,
    exdates: Vec<When>,
    recurrence_id: Option<When>,
    cancelled: bool,
}

/// `PT1H30M`, `P1D`, `-PT15M` → a duration.
fn parse_duration(v: &str) -> Option<Duration> {
    let (neg, body) = v
        .strip_prefix('-')
        .map_or((false, v.trim_start_matches('+')), |b| (true, b));
    let body = body.strip_prefix('P')?;
    let (mut total, mut num, mut in_time) = (Duration::zero(), String::new(), false);
    for c in body.chars() {
        match c {
            'T' => in_time = true,
            '0'..='9' => num.push(c),
            _ => {
                let n: i64 = num.parse().ok()?;
                num.clear();
                total += match (c, in_time) {
                    ('W', _) => Duration::weeks(n),
                    ('D', _) => Duration::days(n),
                    ('H', true) => Duration::hours(n),
                    ('M', true) => Duration::minutes(n),
                    ('S', true) => Duration::seconds(n),
                    _ => return None,
                };
            }
        }
    }
    Some(if neg { -total } else { total })
}

fn read_events(text: &str, local: Tz) -> Vec<Raw> {
    let mut out = Vec::new();
    let mut cur: Option<Raw> = None;
    let mut depth = 0usize; // inside VALARM etc. within an event
    for line in unfold(text) {
        let Some((name, params, value)) = split_line(&line) else {
            continue;
        };
        match (name.as_str(), value.trim().to_ascii_uppercase().as_str()) {
            ("BEGIN", "VEVENT") => {
                cur = Some(Raw::default());
                depth = 0;
                continue;
            }
            ("END", "VEVENT") => {
                if let Some(ev) = cur.take() {
                    if ev.start.is_some() {
                        out.push(ev);
                    }
                }
                continue;
            }
            ("BEGIN", _) if cur.is_some() => {
                depth += 1;
                continue;
            }
            ("END", _) if cur.is_some() => {
                depth = depth.saturating_sub(1);
                continue;
            }
            _ => {}
        }
        let Some(ev) = cur.as_mut() else { continue };
        if depth > 0 {
            continue;
        }
        match name.as_str() {
            "UID" => ev.uid = value.trim().to_owned(),
            "SUMMARY" => ev.summary = unescape(&value).trim().to_owned(),
            "LOCATION" => ev.location = Some(unescape(&value)).filter(|l| !l.trim().is_empty()),
            "DESCRIPTION" => ev.description = Some(unescape(&value)),
            "URL" => ev.url = Some(value.trim().to_owned()),
            "DTSTART" => ev.start = parse_when(&value, &params, local),
            "DTEND" => ev.end = parse_when(&value, &params, local),
            "DURATION" => ev.duration = parse_duration(value.trim()),
            "RRULE" => ev.rrule = Some(value.trim().to_owned()),
            "EXDATE" => ev.exdates.extend(
                value
                    .split(',')
                    .filter_map(|v| parse_when(v, &params, local)),
            ),
            "RECURRENCE-ID" => ev.recurrence_id = parse_when(&value, &params, local),
            "STATUS" => ev.cancelled = value.trim().eq_ignore_ascii_case("CANCELLED"),
            _ => {}
        }
    }
    out
}

/// The first Meet, Zoom, Teams or Webex link in the event's text.
pub fn join_link(texts: &[Option<&str>]) -> Option<String> {
    const HOSTS: &[&str] = &[
        "meet.google.com/",
        "zoom.us/",
        "teams.microsoft.com/",
        "teams.live.com/",
        "webex.com/",
        "whereby.com/",
    ];
    for t in texts.iter().flatten() {
        for (i, _) in t.match_indices("https://") {
            let url: String = t[i..]
                .chars()
                .take_while(|c| {
                    !c.is_whitespace()
                        && !matches!(c, '<' | '>' | '"' | ')' | '(' | ',' | ';' | '\\')
                })
                .collect();
            if HOSTS.iter().any(|h| url.to_ascii_lowercase().contains(h)) {
                return Some(url);
            }
        }
    }
    None
}

struct Rule {
    freq: String,
    interval: i64,
    count: Option<usize>,
    until: Option<When>,
    by_day: Vec<Weekday>,
    by_month_day: Vec<u32>,
}

fn parse_rule(rule: &str, local: Tz) -> Option<Rule> {
    let mut r = Rule {
        freq: String::new(),
        interval: 1,
        count: None,
        until: None,
        by_day: vec![],
        by_month_day: vec![],
    };
    for part in rule.split(';') {
        let (k, v) = part.split_once('=')?;
        match k.to_ascii_uppercase().as_str() {
            "FREQ" => r.freq = v.to_ascii_uppercase(),
            "INTERVAL" => r.interval = v.parse().ok().filter(|n: &i64| *n >= 1)?,
            "COUNT" => r.count = v.parse().ok(),
            "UNTIL" => r.until = parse_when(v, &[], local),
            "BYDAY" => {
                r.by_day = v
                    .split(',')
                    .filter_map(|d| {
                        // "MO" for weekly; "1MO"/"-1FR" (monthly positions) are not supported.
                        let d = d.trim();
                        (d.len() == 2).then_some(())?;
                        Some(match d {
                            "MO" => Weekday::Mon,
                            "TU" => Weekday::Tue,
                            "WE" => Weekday::Wed,
                            "TH" => Weekday::Thu,
                            "FR" => Weekday::Fri,
                            "SA" => Weekday::Sat,
                            "SU" => Weekday::Sun,
                            _ => return None,
                        })
                    })
                    .collect();
            }
            "BYMONTHDAY" => {
                r.by_month_day = v
                    .split(',')
                    .filter_map(|d| d.parse().ok())
                    .filter(|d| (1..=31).contains(d))
                    .collect()
            }
            _ => {}
        }
    }
    matches!(r.freq.as_str(), "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY").then_some(r)
}

fn add_months(d: NaiveDateTime, months: i64, day: u32) -> Option<NaiveDateTime> {
    let total = d.year() as i64 * 12 + d.month0() as i64 + months;
    let (y, m) = (total.div_euclid(12) as i32, total.rem_euclid(12) as u32 + 1);
    NaiveDate::from_ymd_opt(y, m, day).map(|nd| nd.and_time(d.time()))
}

/// The starts (local wall-clock) of a repeating event, in order, until `limit`.
fn starts(
    first: NaiveDateTime,
    rule: &Rule,
    until: Option<NaiveDateTime>,
    from: NaiveDateTime,
    limit: NaiveDateTime,
) -> Vec<NaiveDateTime> {
    let mut out = Vec::new();
    // Without COUNT, whole periods before the window can be skipped, so an event that has repeated
    // daily for years still shows today (COUNT needs every occurrence counted from the start).
    let skip = |period_days: i64| -> i64 {
        if rule.count.is_some() || from <= first {
            return 0;
        }
        ((from - first).num_days() / (period_days * rule.interval) - 1).max(0)
    };
    let stop = |t: NaiveDateTime| until.is_some_and(|u| t > u) || t > limit;
    let push = |t: NaiveDateTime, out: &mut Vec<NaiveDateTime>| -> bool {
        if t < first {
            return true;
        }
        if stop(t) || rule.count.is_some_and(|c| out.len() >= c) || out.len() >= MAX_STEPS {
            return false;
        }
        out.push(t);
        true
    };
    match rule.freq.as_str() {
        "DAILY" => {
            let mut t = first + Duration::days(skip(1) * rule.interval);
            while push(t, &mut out) {
                t += Duration::days(rule.interval);
            }
        }
        "WEEKLY" => {
            let days = if rule.by_day.is_empty() {
                vec![first.weekday()]
            } else {
                rule.by_day.clone()
            };
            let week0 =
                first.date() - Duration::days(first.weekday().num_days_from_monday() as i64);
            'weeks: for w in skip(7).. {
                let monday = week0 + Duration::weeks(w * rule.interval);
                let mut in_week: Vec<NaiveDateTime> = days
                    .iter()
                    .map(|d| {
                        (monday + Duration::days(d.num_days_from_monday() as i64))
                            .and_time(first.time())
                    })
                    .collect();
                in_week.sort();
                for t in in_week {
                    if !push(t, &mut out) {
                        break 'weeks;
                    }
                }
                if (w - skip(7)) as usize > MAX_STEPS {
                    break;
                }
            }
        }
        "MONTHLY" => {
            let days = if rule.by_month_day.is_empty() {
                vec![first.day()]
            } else {
                rule.by_month_day.clone()
            };
            let m0 = skip(31);
            'months: for m in m0..m0 + MAX_STEPS as i64 {
                let mut in_month: Vec<NaiveDateTime> = days
                    .iter()
                    .filter_map(|d| add_months(first, m * rule.interval, *d))
                    .collect();
                in_month.sort();
                for t in in_month {
                    if !push(t, &mut out) {
                        break 'months;
                    }
                }
            }
        }
        _ => {
            // YEARLY: same month and day (29 February only in leap years).
            for y in 0..MAX_STEPS as i64 {
                if let Some(t) = add_months(first, 12 * y * rule.interval, first.day()) {
                    if !push(t, &mut out) {
                        break;
                    }
                } else if add_months(first, 12 * y * rule.interval, 1).is_some_and(|t| t > limit) {
                    break;
                }
            }
        }
    }
    out
}

/// The events of one calendar file that overlap `[from, to)` (ms since 1970), earliest first.
pub fn events_between(text: &str, calendar: &str, from: i64, to: i64, local: Tz) -> Vec<CalEvent> {
    let raws = read_events(text, local);
    let mut out = Vec::new();
    // Moved or cancelled single occurrences, by UID and original start.
    let overrides: Vec<&Raw> = raws.iter().filter(|r| r.recurrence_id.is_some()).collect();
    let limit = DateTime::from_timestamp_millis(to)
        .map_or(NaiveDateTime::MAX, |d| d.naive_utc() + Duration::days(2));
    for r in raws.iter().filter(|r| r.recurrence_id.is_none()) {
        let Some(start) = r.start else { continue };
        let frame = start.frame(local);
        let first = start.naive();
        let length = match (r.end, r.duration) {
            (Some(end), _) => end.frame(local).to_ms(end.naive()) - frame.to_ms(first),
            (None, Some(d)) => d.num_milliseconds(),
            (None, None) if matches!(start, When::Date(_)) => Duration::days(1).num_milliseconds(),
            _ => 0,
        }
        .max(0);
        let all_day = matches!(start, When::Date(_));
        let mut occurrences = match r.rrule.as_deref().and_then(|x| parse_rule(x, local)) {
            Some(rule) => {
                let until = rule.until.map(|u| match (u, frame) {
                    // UNTIL in UTC compared with local starts: convert it to the event's zone.
                    (When::Utc(t), Frame::Zone(tz) | Frame::AllDay(tz)) => {
                        tz.from_utc_datetime(&t).naive_local()
                    }
                    (other, _) => match other {
                        When::Date(d) => d
                            .and_hms_opt(23, 59, 59)
                            .unwrap_or(d.and_time(NaiveTime::MIN)),
                        o => o.naive(),
                    },
                });
                let from_local = DateTime::from_timestamp_millis(from)
                    .map_or(first, |d| d.naive_utc() - Duration::days(2));
                starts(first, &rule, until, from_local, limit)
            }
            None => vec![first],
        };
        if r.cancelled {
            occurrences.clear();
        }
        let ex: Vec<i64> = r
            .exdates
            .iter()
            .map(|w| w.frame(local).to_ms(w.naive()))
            .collect();
        for t in occurrences {
            let s = frame.to_ms(t);
            if ex.contains(&s) {
                continue;
            }
            // A moved or cancelled copy of this occurrence replaces it.
            if overrides.iter().any(|o| {
                o.uid == r.uid
                    && o.recurrence_id
                        .is_some_and(|w| w.frame(local).to_ms(w.naive()) == s)
            }) {
                continue;
            }
            push_event(&mut out, r, calendar, s, s + length, all_day, from, to);
        }
    }
    for o in overrides.iter().filter(|o| !o.cancelled) {
        let Some(start) = o.start else { continue };
        let s = start.frame(local).to_ms(start.naive());
        let e = match (o.end, o.duration) {
            (Some(end), _) => end.frame(local).to_ms(end.naive()),
            (None, Some(d)) => s + d.num_milliseconds(),
            _ => s,
        };
        push_event(
            &mut out,
            o,
            calendar,
            s,
            e.max(s),
            matches!(start, When::Date(_)),
            from,
            to,
        );
    }
    out.sort_by(|a, b| a.start.cmp(&b.start).then_with(|| a.title.cmp(&b.title)));
    out
}

#[allow(clippy::too_many_arguments)]
fn push_event(
    out: &mut Vec<CalEvent>,
    r: &Raw,
    calendar: &str,
    start: i64,
    end: i64,
    all_day: bool,
    from: i64,
    to: i64,
) {
    // Overlaps the window (a zero-length event counts at its start).
    if start >= to || (end <= from && !(end == start && start >= from)) {
        return;
    }
    out.push(CalEvent {
        id: format!(
            "{}@{}",
            if r.uid.is_empty() { &r.summary } else { &r.uid },
            start
        ),
        title: if r.summary.is_empty() {
            "(No title)".to_owned()
        } else {
            r.summary.clone()
        },
        start,
        end,
        all_day,
        location: r.location.clone(),
        join_url: join_link(&[
            r.location.as_deref(),
            r.url.as_deref(),
            r.description.as_deref(),
        ]),
        calendar: calendar.to_owned(),
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    const BERLIN: Tz = chrono_tz::Europe::Berlin;
    fn ms(s: &str) -> i64 {
        DateTime::parse_from_rfc3339(s).unwrap().timestamp_millis()
    }
    fn cal(events: &str) -> String {
        format!("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Test//EN\r\n{events}END:VCALENDAR\r\n")
    }
    fn titles(v: &[CalEvent]) -> Vec<&str> {
        v.iter().map(|e| e.title.as_str()).collect()
    }

    #[test]
    fn a_single_event_in_utc_with_a_meet_link_in_its_description() {
        let text = cal("BEGIN:VEVENT\r\nUID:a1\r\nSUMMARY:Stand-up\r\nDTSTART:20261201T090000Z\r\nDTEND:20261201T091500Z\r\nDESCRIPTION:Join: https://meet.google.com/abc-defg-hij\\nThanks\r\nBEGIN:VALARM\r\nTRIGGER:-PT10M\r\nDESCRIPTION:ignore https://zoom.us/j/1\r\nEND:VALARM\r\nEND:VEVENT\r\n");
        let v = events_between(
            &text,
            "Work",
            ms("2026-12-01T00:00:00Z"),
            ms("2026-12-02T00:00:00Z"),
            BERLIN,
        );
        assert_eq!(v.len(), 1);
        assert_eq!(v[0].start, ms("2026-12-01T09:00:00Z"));
        assert_eq!(v[0].end, ms("2026-12-01T09:15:00Z"));
        assert_eq!(
            v[0].join_url.as_deref(),
            Some("https://meet.google.com/abc-defg-hij")
        );
        assert_eq!(v[0].calendar, "Work");
        assert!(!v[0].all_day);
    }

    #[test]
    fn folded_lines_escapes_and_quoted_params_are_read() {
        let text = cal("BEGIN:VEVENT\r\nUID:a2\r\nSUMMARY:Physics\\, week 3\r\nLOCATION;ALTREP=\"http://x:y\":Room 1\r\n 01\r\nDTSTART;TZID=Europe/Berlin:20261202T100000\r\nDURATION:PT1H30M\r\nEND:VEVENT\r\n");
        let v = events_between(
            &text,
            "Uni",
            ms("2026-12-01T00:00:00Z"),
            ms("2026-12-03T00:00:00Z"),
            BERLIN,
        );
        assert_eq!(v[0].title, "Physics, week 3");
        assert_eq!(v[0].location.as_deref(), Some("Room 101"));
        assert_eq!(
            v[0].start,
            ms("2026-12-02T09:00:00Z"),
            "10:00 in Berlin is 09:00 UTC in winter"
        );
        assert_eq!(v[0].end - v[0].start, 90 * 60_000);
    }

    #[test]
    fn a_weekly_meeting_keeps_its_local_time_across_daylight_saving() {
        // Every Monday 09:00 Berlin from 23 March 2026; clocks go forward on 29 March.
        let text = cal("BEGIN:VEVENT\r\nUID:w1\r\nSUMMARY:Team\r\nDTSTART;TZID=Europe/Berlin:20260323T090000\r\nDTEND;TZID=Europe/Berlin:20260323T093000\r\nRRULE:FREQ=WEEKLY;BYDAY=MO\r\nEND:VEVENT\r\n");
        let v = events_between(
            &text,
            "Work",
            ms("2026-03-23T00:00:00Z"),
            ms("2026-04-07T00:00:00Z"),
            BERLIN,
        );
        let starts: Vec<i64> = v.iter().map(|e| e.start).collect();
        assert_eq!(
            starts,
            vec![
                ms("2026-03-23T08:00:00Z"),
                ms("2026-03-30T07:00:00Z"),
                ms("2026-04-06T07:00:00Z")
            ]
        );
    }

    #[test]
    fn repeats_honour_count_until_interval_byday_and_exdate() {
        let text = cal(concat!(
            "BEGIN:VEVENT\r\nUID:c\r\nSUMMARY:Count\r\nDTSTART:20261201T080000Z\r\nRRULE:FREQ=DAILY;COUNT=3\r\nEND:VEVENT\r\n",
            "BEGIN:VEVENT\r\nUID:u\r\nSUMMARY:Until\r\nDTSTART:20261201T090000Z\r\nRRULE:FREQ=DAILY;UNTIL=20261202T090000Z\r\nEND:VEVENT\r\n",
            "BEGIN:VEVENT\r\nUID:i\r\nSUMMARY:Every other day\r\nDTSTART:20261201T100000Z\r\nRRULE:FREQ=DAILY;INTERVAL=2\r\nEXDATE:20261203T100000Z\r\nEND:VEVENT\r\n",
            "BEGIN:VEVENT\r\nUID:b\r\nSUMMARY:Lectures\r\nDTSTART:20261201T110000Z\r\nRRULE:FREQ=WEEKLY;BYDAY=TU,TH\r\nEND:VEVENT\r\n",
        ));
        let v = events_between(
            &text,
            "x",
            ms("2026-12-01T00:00:00Z"),
            ms("2026-12-08T00:00:00Z"),
            BERLIN,
        );
        let count = |t: &str| v.iter().filter(|e| e.title == t).count();
        assert_eq!(count("Count"), 3);
        assert_eq!(count("Until"), 2);
        assert_eq!(
            count("Every other day"),
            3,
            "1st, 5th and 7th; the 3rd was cancelled"
        );
        assert_eq!(count("Lectures"), 2, "Tue 1 and Thu 3 December");
    }

    #[test]
    fn a_moved_occurrence_replaces_the_original_and_a_cancelled_one_disappears() {
        let text = cal(concat!(
            "BEGIN:VEVENT\r\nUID:m\r\nSUMMARY:1:1\r\nDTSTART:20261201T140000Z\r\nDTEND:20261201T143000Z\r\nRRULE:FREQ=DAILY;COUNT=3\r\nEND:VEVENT\r\n",
            "BEGIN:VEVENT\r\nUID:m\r\nRECURRENCE-ID:20261202T140000Z\r\nSUMMARY:1:1 (moved)\r\nDTSTART:20261202T160000Z\r\nDTEND:20261202T163000Z\r\nEND:VEVENT\r\n",
            "BEGIN:VEVENT\r\nUID:m\r\nRECURRENCE-ID:20261203T140000Z\r\nSTATUS:CANCELLED\r\nDTSTART:20261203T140000Z\r\nEND:VEVENT\r\n",
            "BEGIN:VEVENT\r\nUID:gone\r\nSUMMARY:Cancelled meeting\r\nSTATUS:CANCELLED\r\nDTSTART:20261201T150000Z\r\nEND:VEVENT\r\n",
        ));
        let v = events_between(
            &text,
            "x",
            ms("2026-12-01T00:00:00Z"),
            ms("2026-12-05T00:00:00Z"),
            BERLIN,
        );
        assert_eq!(titles(&v), vec!["1:1", "1:1 (moved)"]);
        assert_eq!(v[1].start, ms("2026-12-02T16:00:00Z"));
    }

    #[test]
    fn all_day_events_cover_the_local_day() {
        let text = cal("BEGIN:VEVENT\r\nUID:d\r\nSUMMARY:Exam week\r\nDTSTART;VALUE=DATE:20261207\r\nDTEND;VALUE=DATE:20261212\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:bd\r\nSUMMARY:Birthday\r\nDTSTART;VALUE=DATE:20250310\r\nRRULE:FREQ=YEARLY\r\nEND:VEVENT\r\n");
        let v = events_between(
            &text,
            "x",
            ms("2026-12-08T00:00:00Z"),
            ms("2026-12-09T00:00:00Z"),
            BERLIN,
        );
        assert_eq!(titles(&v), vec!["Exam week"]);
        assert!(v[0].all_day);
        assert_eq!(v[0].start, ms("2026-12-06T23:00:00Z"), "midnight in Berlin");
        let b = events_between(
            &text,
            "x",
            ms("2027-03-01T00:00:00Z"),
            ms("2027-03-31T00:00:00Z"),
            BERLIN,
        );
        assert_eq!(titles(&b), vec!["Birthday"]);
    }

    #[test]
    fn monthly_and_windows_time_zone_names() {
        let text = cal("BEGIN:VEVENT\r\nUID:r\r\nSUMMARY:Rent\r\nDTSTART;TZID=India Standard Time:20261101T090000\r\nRRULE:FREQ=MONTHLY\r\nEND:VEVENT\r\n");
        let v = events_between(
            &text,
            "x",
            ms("2026-12-01T00:00:00Z"),
            ms("2027-01-31T00:00:00Z"),
            BERLIN,
        );
        assert_eq!(
            v.iter().map(|e| e.start).collect::<Vec<_>>(),
            vec![ms("2026-12-01T03:30:00Z"), ms("2027-01-01T03:30:00Z")]
        );
    }

    #[test]
    fn junk_and_endless_rules_are_safe() {
        assert!(events_between("not a calendar", "x", 0, i64::MAX / 2, BERLIN).is_empty());
        let text = cal("BEGIN:VEVENT\r\nUID:z\r\nSUMMARY:Forever\r\nDTSTART:20000101T000000Z\r\nRRULE:FREQ=DAILY\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nSUMMARY:No start\r\nEND:VEVENT\r\n");
        let v = events_between(
            &text,
            "x",
            ms("2026-12-01T00:00:00Z"),
            ms("2026-12-02T00:00:00Z"),
            BERLIN,
        );
        assert_eq!(
            titles(&v),
            vec!["Forever"],
            "a daily event since 2000 still shows today"
        );
    }

    #[test]
    fn feeds_and_links() {
        let stored = serde_json::json!({ "feeds": [
            { "id": "a", "name": "Work", "url": "webcal://calendar.google.com/calendar/ical/x/basic.ics" },
            { "id": "b", "url": "http://insecure.example/cal.ics" },
            { "id": "", "url": "https://x.example/c.ics" },
            { "id": "c", "url": "https://outlook.office365.com/owa/calendar/x/calendar.ics" }
        ]});
        let feeds = parse_feeds(Some(&stored));
        assert_eq!(feeds.len(), 2);
        assert_eq!(
            feeds[0].url,
            "https://calendar.google.com/calendar/ical/x/basic.ics"
        );
        assert_eq!(feeds[1].name, "Calendar");
        assert_eq!(
            join_link(&[Some("Zoom: https://us02web.zoom.us/j/123?pwd=x, call in")]).as_deref(),
            Some("https://us02web.zoom.us/j/123?pwd=x")
        );
        assert_eq!(join_link(&[Some("https://example.com"), None]), None);
    }
}
