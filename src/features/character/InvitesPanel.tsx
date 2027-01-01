import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Lock } from "lucide-react";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/features/shell/PageHeader";
import { usePref } from "@/features/guide/usePref";
import { useSetting } from "@/hooks/useTheme";
import { errorMessage, ipc, type InviteCharacter, type Invites } from "@/ipc";
import { cn } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { SpritePet } from "./SpritePet";

const INVITES = ["invites"] as const;
/** Set once the person has opened invites: from then on the page asks by itself when it is shown. */
export const INVITES_PREF = "ui.invites_opened";
const SITE = "https://pluto.desktop-productivty.workers.dev";

/** ABCD2345 as people read it out. */
export const showCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** What the Copy button puts on the clipboard. */
export const inviteText = (code: string) =>
  `I use Pluto, a small companion for the desktop that keeps tasks, time and notes: ${SITE}\nMy code is ${showCode(code)}. Enter it in Pluto under Character, Invite a friend, in the first 14 days. We both get a new character.`;

/** Friends still needed for the next character. */
export function toNext(active: number, each: number): { have: number; need: number } {
  const n = Math.max(1, each);
  return { have: active % n, need: n - (active % n) };
}

const WHY: Partial<Record<Invites["phase"], string>> = {
  not_open: "Invites aren't open yet. They open with one of the next versions of Pluto.",
  not_ready: "Pluto's server doesn't know this computer yet. Leave Pluto open for a while, then try again.",
  offline: "Couldn't reach Pluto's server. What you unlocked stays yours.",
  off: "This copy of Pluto was built without the address of Pluto's server, so invites don't work in it.",
};

/**
 * Invite a friend (FR-122, ON-0). Two friends who really use Pluto unlock one of nine characters,
 * and the friend gets one too. The server decides; this shows it. Nothing is sent before the
 * person presses the button here.
 */
export function InvitesPanel() {
  const qc = useQueryClient();
  const opened = usePref(INVITES_PREF, (raw) => raw === true);
  const asks = opened.value === true;
  const { data, isFetching, refetch } = useQuery({
    queryKey: [...INVITES, asks],
    queryFn: () => (asks ? ipc.invitesStatus() : ipc.invitesLook()),
    enabled: !opened.loading,
    staleTime: 60_000,
    retry: false,
  });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const act = async (todo: () => Promise<Invites>, done: (now: Invites) => void) => {
    setBusy(true);
    setProblem(null);
    try {
      const now = await todo();
      // A look that is still on its way must not put the old answer back.
      await qc.cancelQueries({ queryKey: INVITES });
      qc.setQueryData([...INVITES, true], now);
      done(now);
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const status = data?.status ?? null;
  const why = data ? WHY[data.phase] : undefined;
  return (
    <section aria-label="Invite a friend" className="mt-6 flex flex-col gap-3">
      <div>
        <h2 className="text-[15px] font-semibold">Invite a friend</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
        {`${status?.friends_per_reward ?? 2} friends who use Pluto get you one new character, and each friend gets one too. Only looks: nothing in Pluto waits behind this.`}
      </p>
      </div>

      {data?.phase === "not_asked" && (
        <Panel className="p-4">
          <p className="text-[13px]">Pluto asks its server for a code. It sends this installation&rsquo;s random number and nothing about you or your work.</p>
          <Button size="sm" className="mt-3" onClick={() => void opened.set(true)}>Get my code</Button>
        </Panel>
      )}
      {why && (
        <Panel className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p role="status" className="min-w-0 flex-1 text-[13px]">{why}</p>
          {data?.phase !== "off" && <Button size="sm" variant="outline" disabled={isFetching} onClick={() => void refetch()}>{isFetching ? "Asking…" : "Try again"}</Button>}
        </Panel>
      )}

      {status && (
        <div className="grid gap-3 sm:grid-cols-2">
          <MyCode code={status.code} active={status.friends.active} waiting={status.friends.waiting} each={status.friends_per_reward} credits={status.credits} />
          <Panel className="p-4">
            {status.invited === "no" ? (
              <form onSubmit={(e) => { e.preventDefault(); void act(() => ipc.invitesRedeem(code), () => { setCode(""); notify.success("Your friend's code is in"); }); }}>
                <label htmlFor="friend-code" className="text-[13px] font-medium">A friend invited me</label>
                <div className="mt-2 flex gap-1.5">
                  <Input id="friend-code" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setProblem(null); }} placeholder="ABCD-2345" autoComplete="off" spellCheck={false} maxLength={12} className="font-mono" aria-describedby="friend-code-hint" />
                  <Button size="sm" type="submit" className="h-9" disabled={busy || !code.trim()}>Use code</Button>
                </div>
                <p id="friend-code-hint" className="mt-2 text-xs text-muted-foreground">Works in the first 14 days after installing. Your character comes once Pluto was open on 3 different days.</p>
              </form>
            ) : (
              <>
                <p className="text-[13px] font-medium">A friend invited you</p>
                <p className="mt-1 text-xs text-muted-foreground">{status.invited === "active" ? "Your character for joining is unlocked. Thank you for staying." : "Your character comes once Pluto was open on 3 different days."}</p>
              </>
            )}
          </Panel>
        </div>
      )}
      {problem && <p role="alert" className="text-[13px] text-destructive">{problem}</p>}
      {data && data.characters.length > 0 && (
        <Characters list={data.characters} credits={status?.credits ?? 0} busy={busy}
          onChoose={(c) => void act(() => ipc.invitesClaim(c.pack.id), () => {
            void qc.invalidateQueries({ queryKey: ["pets", "library"] });
            notify.success(`${c.pack.display_name} is yours`);
          })} />
      )}
    </section>
  );
}

function MyCode({ code, active, waiting, each, credits }: { code: string; active: number; waiting: number; each: number; credits: number }) {
  const { have, need } = toNext(active, each);
  const copy = async () => {
    try { await navigator.clipboard.writeText(inviteText(code)); notify.success("Invitation copied", { description: "Paste it in a message to a friend." }); } catch { notify.error("Could not copy"); }
  };
  return (
    <Panel className="p-4">
      <p className="text-[13px] font-medium">My code</p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <output className="select-text whitespace-nowrap font-mono text-lg font-semibold tracking-wider" aria-label="My invite code">{showCode(code)}</output>
        <Button size="sm" variant="secondary" onClick={() => void copy()}><Copy className="size-4" /> Copy invitation</Button>
      </div>
      <div className="mt-3 flex gap-1" role="img" aria-label={`${have} of ${each} friends for the next character`}>
        {Array.from({ length: each }, (_, i) => <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < have ? "bg-primary" : "bg-muted")} />)}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {credits > 0 ? `You can choose ${credits === 1 ? "a character" : `${credits} characters`} below.` : `${need} more ${need === 1 ? "friend" : "friends"} for the next character.`}
        {waiting > 0 && ` ${waiting} ${waiting === 1 ? "friend has" : "friends have"} started; a friend counts once Pluto was open on 3 different days.`}
      </p>
    </Panel>
  );
}

/** The nine characters: pick a name to see it move. One at a time, so nine big pictures are never open at once. */
function Characters({ list, credits, busy, onChoose }: { list: InviteCharacter[]; credits: number; busy: boolean; onChoose: (c: InviteCharacter) => void }) {
  const [current, setCurrent] = useSetting("pet.pack");
  const [picked, setPicked] = useState<string | null>(null);
  const shown = list.find((c) => c.pack.id === picked) ?? list.find((c) => c.unlocked) ?? list[0];
  const { data: sheet } = useQuery({ queryKey: ["pets", "sheet", shown?.pack.id], queryFn: () => ipc.petsSheet(shown?.pack.id ?? ""), enabled: Boolean(shown), staleTime: Infinity });
  if (!shown) return null;
  const inUse = current === shown.pack.id;
  return (
    <Panel className="grid gap-4 p-4 sm:grid-cols-[auto_minmax(0,1fr)]">
      <div className="grid size-32 place-items-center self-center overflow-hidden rounded-lg bg-muted/40">
        {sheet && <SpritePet key={shown.pack.id} sheet={sheet} size={112} label={`${shown.pack.display_name} (preview)`} />}
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold">{shown.pack.display_name}</p>
          <span className="ml-auto">
            {shown.unlocked ? (
              <Button size="sm" variant={inUse ? "default" : "outline"} aria-pressed={inUse} onClick={() => void setCurrent(shown.pack.id)}>{inUse ? "In use" : "Use"}</Button>
            ) : credits > 0 ? (
              <ConfirmAction message={`Choose ${shown.pack.display_name}? You can't swap it later.`} verb="Choose" destructive={false} onConfirm={() => onChoose(shown)}>
                <Button size="sm" disabled={busy}>Choose</Button>
              </ConfirmAction>
            ) : (
              <span className="flex items-center gap-1 text-xs text-muted-foreground"><Lock className="size-3.5" aria-hidden /> Unlocks by inviting</span>
            )}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{shown.pack.description}</p>
        <div role="group" aria-label="Characters to unlock" className="mt-3 flex flex-wrap gap-1.5">
          {list.map((c) => (
            <Button key={c.pack.id} size="sm" variant={c === shown ? "secondary" : "outline"} aria-pressed={c === shown} onClick={() => setPicked(c.pack.id)}>
              {c.unlocked ? <Check className="size-3.5" aria-hidden /> : <Lock className="size-3.5 opacity-60" aria-hidden />}
              {c.pack.display_name}
              <span className="sr-only">{c.unlocked ? "(yours)" : "(locked)"}</span>
            </Button>
          ))}
        </div>
      </div>
    </Panel>
  );
}
