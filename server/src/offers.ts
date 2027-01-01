import type { D1Like } from "./api";
import { nothing } from "./http";

/**
 * The payment test (M-PROOF): how many people saw the early offers page and pressed each Buy
 * button. Without the first number, "nobody paid" can't be told from "nobody came". Only daily
 * totals: no address, no cookie, nothing about the person. Payments are the payment company's count.
 */
export const OFFER_EVENTS = ["visit", "limits", "worklog"] as const;
const CORS = { "access-control-allow-origin": "*" };

/** POST /v1/offer with one word as its text. */
export async function countOffer(req: Request, db: D1Like, day: string, robots: RegExp): Promise<Response> {
  const what = (await req.text()).slice(0, 20);
  if (!(OFFER_EVENTS as readonly string[]).includes(what)) return nothing(400, CORS);
  const ua = req.headers.get("user-agent") ?? "";
  if (ua && !robots.test(ua)) {
    await db.prepare("INSERT INTO offer_counts (day, what, count) VALUES (?, ?, 1) ON CONFLICT(day, what) DO UPDATE SET count = count + 1").bind(day, what).run();
  }
  return nothing(204, CORS);
}

export type OfferReport = Record<(typeof OFFER_EVENTS)[number], number>;
export async function offerReport(db: D1Like): Promise<OfferReport> {
  const out: OfferReport = { visit: 0, limits: 0, worklog: 0 };
  // The list must still open when the table is missing (an older database).
  const rows = await db.prepare("SELECT what, SUM(count) AS n FROM offer_counts GROUP BY what").all<{ what: string; n: number }>().catch(() => ({ results: [] }));
  for (const r of rows.results) if (r.what in out) out[r.what as keyof OfferReport] = Number(r.n);
  return out;
}
