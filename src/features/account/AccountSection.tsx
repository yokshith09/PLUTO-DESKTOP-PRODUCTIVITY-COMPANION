import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Row, Section } from "@/features/settings/parts";
import { errorMessage, ipc, type Account } from "@/ipc";
import { notify } from "@/lib/notify";

const ACCOUNT = ["account"] as const;
const OS: Record<string, string> = { windows: "Windows", macos: "Mac", linux: "Linux" };
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

/**
 * Settings, Profile, Account (ON-2; owner 2027-01-02: "sign in - in app"). Optional: nothing on
 * this computer needs it. No password: a code by email. Nothing is sent before "Email me a code".
 */
export function AccountSection() {
  const qc = useQueryClient();
  const { data, error, refetch, isFetching } = useQuery({ queryKey: ACCOUNT, queryFn: () => ipc.accountLook(), staleTime: 60_000, retry: false });
  const show = (now: Account) => qc.setQueryData(ACCOUNT, now);
  return (
    <Section title="Account">
      {error ? (
        <Row label="Couldn't look up your account" hint={errorMessage(error)}><Button size="sm" variant="outline" disabled={isFetching} onClick={() => void refetch()}>Try again</Button></Row>
      ) : !data ? (
        <p className="py-3.5 text-[13px] text-muted-foreground">Looking…</p>
      ) : data.phase === "off" ? (
        <Row label="Signing in isn't open yet" hint="It comes with one of the next versions, for what you do together with friends. You won't need an account for anything Pluto does now."><span /></Row>
      ) : data.phase === "signed_out" ? (
        <SignIn onDone={show} />
      ) : (
        <SignedIn account={data} onChange={show} onRetry={() => void refetch()} busy={isFetching} />
      )}
    </Section>
  );
}

/** Runs one request at a time and keeps what went wrong for the page to show. */
function useTry() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const run = async (todo: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await todo();
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, problem, setProblem, run };
}

function SignIn({ onDone }: { onDone: (a: Account) => void }) {
  const [email, setEmail] = useState("");
  const [adult, setAdult] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const { busy, problem, setProblem, run } = useTry();

  const send = () => run(async () => {
    const to = email.trim();
    await ipc.accountSendCode(to, adult);
    setCode("");
    setSentTo(to);
  });
  const signIn = () => run(async () => {
    onDone(await ipc.accountSignIn(code));
    notify.success("You are signed in.");
  });
  const wrong = problem && <p role="alert" className="text-xs text-destructive">{problem}</p>;

  if (sentTo) {
    return (
      <form className="space-y-3 py-4" onSubmit={(e) => { e.preventDefault(); void signIn(); }}>
        <div>
          <label htmlFor="account-code" className="text-[13px] font-medium">Type the code from the email</label>
          <p className="text-xs text-muted-foreground">Sent to <b className="font-medium text-foreground">{sentTo}</b>. It works for ten minutes. Not there? Look in your spam folder.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input id="account-code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={9} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value)} className="w-36 font-mono tracking-widest" />
          <Button type="submit" disabled={busy || code.replace(/\D/g, "").length !== 6}>Sign in</Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void send()}>Send a new code</Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => { setSentTo(null); setProblem(null); }}>Change address</Button>
        </div>
        {wrong}
      </form>
    );
  }
  return (
    <form className="space-y-3 py-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <div>
        <label htmlFor="account-email" className="text-[13px] font-medium">Sign in with your email</label>
        <p className="text-xs text-muted-foreground">You don't need this: everything on this computer works without an account. It is the first step towards friends and study groups, which aren't built yet. There is no password; we email you a code.</p>
      </div>
      <Input id="account-email" type="email" autoComplete="email" maxLength={254} placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="max-w-sm" />
      <label className="flex items-center gap-2.5 text-[13px]">
        <input type="checkbox" className="size-4" checked={adult} onChange={(e) => setAdult(e.target.checked)} /> I am 18 or over
      </label>
      <Button type="submit" disabled={busy || !adult || !email.trim()}>{busy ? "Sending…" : "Email me a code"}</Button>
      {wrong}
      <Kept />
    </form>
  );
}

/** Exactly what leaves this computer and what stays on the server (owner: "say exactly what is stored"). */
function Kept() {
  return (
    <details className="text-xs text-muted-foreground">
      <summary className="w-fit cursor-pointer rounded outline-none focus-visible:ring-2 focus-visible:ring-ring">What is kept about you</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>Your address goes to Resend, the service that delivers the code. Resend keeps a record of the emails it sent.</li>
        <li>Our server keeps a scrambled form of your address, not the address itself. The address stays in a small file on this computer until you sign out.</li>
        <li>It also keeps the day you joined, the day you last used the account, that you are 18 or over, and for each computer whether it is Windows or a Mac and the day it was last used.</li>
        <li>Nothing from your tasks, notes, time, diary or vault is sent.</li>
        <li>Delete account removes all of it from our server at once.</li>
      </ul>
    </details>
  );
}

function SignedIn({ account: a, onChange, onRetry, busy: looking }: { account: Account; onChange: (a: Account) => void; onRetry: () => void; busy: boolean }) {
  const [asking, setAsking] = useState(false);
  const { busy, problem, setProblem, run } = useTry();
  const out = (everywhere: boolean) => run(async () => onChange(await ipc.accountSignOut(everywhere)));
  const remove = () => run(async () => {
    const now = await ipc.accountDelete();
    setAsking(false);
    onChange(now);
    notify.success("Your account is deleted.");
  });
  const offline = a.phase === "offline";
  return (
    <>
      <Row label={a.email ?? "Signed in"} hint={offline ? "You are signed in, but Pluto's server can't be reached right now. Everything on this computer works." : a.joined_day ? `Signed in. Account made on ${day(a.joined_day)}.` : "Signed in."}>
        {offline && <Button size="sm" variant="outline" disabled={looking} onClick={onRetry}>Try again</Button>}
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void out(false)}>Sign out</Button>
      </Row>
      {a.computers.length > 0 && (
        <Row label="Signed-in computers" hint={a.computers.map((c) => `${OS[c.os] ?? "Computer"}${c.this_one ? " (this one)" : ""}, last used ${day(c.last_day)}`).join(" · ")}>
          {a.computers.length > 1 && <Button size="sm" variant="outline" disabled={busy} onClick={() => void out(true)}>Sign out everywhere</Button>}
        </Row>
      )}
      <Row label="Delete account" hint="Removes everything our server keeps about your account. What is on this computer stays.">
        <Button size="sm" variant="destructive" disabled={busy || offline} onClick={() => { setProblem(null); setAsking(true); }}>Delete account…</Button>
      </Row>
      {problem && !asking && <p role="alert" className="py-3 text-xs text-destructive">{problem}</p>}
      <div className="py-3"><Kept /></div>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogTitle className="text-base font-semibold">Delete your account?</DialogTitle>
          <DialogDescription className="text-[13px] text-muted-foreground">Our server forgets you, and every computer is signed out. Your tasks, notes and time on this computer are not touched. This can't be undone.</DialogDescription>
          {problem && <p role="alert" className="text-xs text-destructive">{problem}</p>}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>Keep it</Button>
            <Button size="sm" variant="destructive" disabled={busy} onClick={() => void remove()}>Delete account</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
