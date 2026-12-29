import type { D1Like } from "./api";
import { json, nothing, textFields } from "./http";

/**
 * The paid-plan waitlist (owner 2026-12-29). The website form sends an email address, with
 * consent, and optionally what the person would most want from a paid plan. No IP address is
 * read or stored. The answer never says whether an address was already on the list.
 *
 *   GET  /v1/waitlist        is it open? The website shows the form only when this answers.
 *   POST /v1/waitlist        join {email, want?, page, agree: "yes", website: ""}
 *   POST /v1/waitlist/leave  {email}: the address is deleted
 *   GET  /v1/admin/waitlist  the list, for the owner
 */
export const WANTS = ["resume-work", "client-report", "ask-my-day", "memory-for-ai", "meetings-study", "do-tasks", "characters"] as const;
export const WAITLIST_PAGES = ["pricing", "assistants", "features", "download", "home"] as const;
/** At most this many new addresses an hour, for the whole site: a script can't fill the database. */
export const JOINS_PER_HOUR = 200;

const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
export function cleanEmail(raw: string | undefined): string | null {
  const e = (raw ?? "").trim().toLowerCase();
  return e.length >= 6 && e.length <= 254 && EMAIL.test(e) && !e.includes("..") ? e : null;
}

const CORS = { "access-control-allow-origin": "*" };
const oneOf = (list: readonly string[], v: string | undefined, other: string) => (v && list.includes(v) ? v : other);

export async function waitlist(req: Request, db: D1Like, now: Date, leave: boolean): Promise<Response> {
  if (req.method === "OPTIONS") {
    return nothing(204, { ...CORS, "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" });
  }
  if (req.method === "GET" && !leave) {
    // Fails (500) while the table is missing, so the website keeps its form hidden until then.
    await db.prepare("SELECT 1 FROM waitlist LIMIT 1").first();
    return json({ open: true }, 200, CORS);
  }
  if (req.method !== "POST") return nothing(405, CORS);
  const body = textFields(await req.text(), leave ? ["email"] : ["email", "want", "page", "agree", "website"], 1024);
  if (!body) return json({ error: "Bad request." }, 400, CORS);
  const email = cleanEmail(body.email);
  if (!email) return json({ error: "That email address doesn't look right." }, 400, CORS);
  if (leave) {
    await db.prepare("DELETE FROM waitlist WHERE email = ?").bind(email).run();
    return json({ ok: true }, 200, CORS);
  }
  if (body.agree !== "yes") return json({ error: "Tick the box so we may email you." }, 400, CORS);
  // A field people never see: only scripts fill it in. They get the same answer as everyone.
  if (body.website) return json({ ok: true }, 200, CORS);
  const iso = now.toISOString();
  const hour = iso.slice(0, 13);
  const busy = await db.prepare("SELECT COUNT(*) AS n FROM waitlist WHERE hour = ?").bind(hour).first<{ n: number }>();
  if ((busy?.n ?? 0) >= JOINS_PER_HOUR) return json({ error: "Too many people at once. Try again in an hour." }, 429, CORS);
  // Joining again only changes the wish, and only when one was picked.
  await db.prepare(
    "INSERT INTO waitlist (email, want, page, day, hour) VALUES (?, ?, ?, ?, ?) " +
      "ON CONFLICT(email) DO UPDATE SET want = CASE WHEN excluded.want = 'unsaid' THEN want ELSE excluded.want END",
  ).bind(email, oneOf(WANTS, body.want, "unsaid"), oneOf(WAITLIST_PAGES, body.page, "home"), iso.slice(0, 10), hour).run();
  return json({ ok: true }, 200, CORS);
}

export interface WaitlistReport {
  total: number;
  wants: { want: string; people: number }[];
  people: { email: string; want: string; page: string; day: string }[];
}

export async function waitlistReport(db: D1Like): Promise<WaitlistReport> {
  const people = (await db.prepare("SELECT email, want, page, day FROM waitlist ORDER BY day DESC, email LIMIT 5000").all<WaitlistReport["people"][number]>()).results;
  const wants = (await db.prepare("SELECT want, COUNT(*) AS people FROM waitlist GROUP BY want ORDER BY people DESC, want").all<{ want: string; people: number }>()).results;
  return {
    total: wants.reduce((n, w) => n + Number(w.people), 0),
    wants: wants.map((w) => ({ want: String(w.want), people: Number(w.people) })),
    people: people.map((p) => ({ email: String(p.email), want: String(p.want), page: String(p.page), day: String(p.day) })),
  };
}
