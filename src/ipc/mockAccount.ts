// Browser/test stand-in for signing in: the code is always 123456 and nothing is sent.
import type { Account } from "./types";

type Fail = (code: "VALIDATION", message: string) => never;

export function makeAccount(fail: Fail) {
  const out = (): Account => ({ phase: "signed_out", email: null, joined_day: null, computers: [] });
  let now = out();
  let asked: string | null = null;
  return {
    account_look: () => structuredClone(now),
    account_send_code: (a: Record<string, unknown>) => {
      const email = String(a.email).trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail("VALIDATION", "That email address doesn't look right.");
      if (a.adult !== true) fail("VALIDATION", "Accounts are for people who are 18 or over.");
      asked = email;
      return null;
    },
    account_sign_in: (a: Record<string, unknown>) => {
      if (!asked) return fail("VALIDATION", "That code doesn't work any more. Ask for a new one.");
      if (String(a.code).replace(/[\s-]/g, "") !== "123456") return fail("VALIDATION", "That is not the code. Check the email and try again.");
      now = {
        phase: "signed_in", email: asked, joined_day: "2027-01-02",
        computers: [{ os: "windows", last_day: "2027-01-02", this_one: true }, { os: "macos", last_day: "2026-12-30", this_one: false }],
      };
      asked = null;
      return structuredClone(now);
    },
    account_sign_out: () => structuredClone((now = out())),
    account_delete: () => structuredClone((now = out())),
  };
}
