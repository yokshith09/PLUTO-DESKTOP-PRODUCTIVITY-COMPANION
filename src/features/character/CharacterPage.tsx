import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel } from "@/features/shell/PageHeader";
import { BEAR_POSES, Bear, type BearPose } from "@/features/shell/Bear";
import { BACK_TURN_SHAKE, playEmote, type EmoteRun } from "@/pet/emotes";
import { InvitesPanel } from "./InvitesPanel";
import { PetLibrary } from "./PetLibrary";
import { PackPreview } from "./PackPreview";
import { useQuery } from "@tanstack/react-query";
import { ipc, type PetPack } from "@/ipc";
import { SpritePet } from "./SpritePet";
import { NudgeSettings } from "@/features/settings/NudgeSettings";
import { CompanionPanel, PetSection } from "@/features/companion/CompanionPanel";
import { WardrobePanel } from "@/features/wardrobe/WardrobePanel";
import { useWorn } from "@/features/wardrobe/useWardrobe";
import { TabTantrumRow } from "./TabTantrumRow";
import { ReactionsPanel } from "@/features/companion/ReactionsPanel";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { usePref } from "@/features/guide/usePref";
import { CALL_MODE_PREF, GAME_MODE_PREF, parseCallMode } from "@/pet/callMode";
import { useSetting } from "@/hooks/useTheme";

const SIZES = { S: 64, M: 96, L: 128 } as const;

/** What each pose is for, as shown on the preview buttons. */
const POSE_LABELS: Record<BearPose, string> = {
  idle: "Idle", wave: "Hello (hover)", type: "Typing with you", wait: "Waiting for you", stow: "Laptop away", sleep: "Sleepy", work: "Working", cheer: "Task done", party: "All done",
  catch: "Task added", worried: "Worried", ring: "Reminder", toss: "Task deleted", jump: "Jump", sad: "Failed", review: "Reviewing",
  turn: "Three-quarter view", back: "Back view", back_look: "Looking back",
};

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
      <div className="min-w-[10rem] flex-1">
        <p className="text-[13px] font-medium">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

export function CharacterPage() {
  const { data: packs = [] } = useQuery({ queryKey: ["pets", "library"], queryFn: ipc.petsList });
  const [activePack] = useSetting("pet.pack");
  // The big preview follows the character in use (owner 2026-10-27); clicking another card previews
  // it until the character in use changes.
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  useEffect(() => setPicked(undefined), [activePack]);
  const shown = picked === undefined ? (activePack ?? null) : picked;
  const shownPack = shown ? packs.find((p) => p.id === shown) : undefined;
  const [pose, setPose] = useState<BearPose>("idle");
  const worn = useWorn();
  const [replay, setReplay] = useState(0);
  const [visible, setVisible] = useSetting("pet.visible");
  const [size, setSize] = useSetting("pet.size");
  const [opacity, setOpacity] = useSetting("pet.opacity");
  const [onTop, setOnTop] = useSetting("pet.always_on_top");
  const [typing, setTyping] = useSetting("pet.typing");
  const [hoverCard, setHoverCard] = useSetting("pet.hover_card");
  const [hideFullscreen, setHideFullscreen] = useSetting("pet.hide_fullscreen");
  const callMode = usePref(CALL_MODE_PREF, parseCallMode);
  const gameMode = usePref(GAME_MODE_PREF, parseCallMode);
  const [follow, setFollow] = useSetting("pet.follow_pointer");
  const [throws, setThrows] = useSetting("pet.throw");
  const [wander, setWander] = useSetting("pet.wander");
  const px = SIZES[size ?? "M"];
  const emote = useRef<EmoteRun | null>(null);
  useEffect(() => () => emote.current?.cancel(), []);
  const playBackTurn = () => {
    emote.current?.cancel();
    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    emote.current = playEmote(BACK_TURN_SHAKE, { restore: "idle", set: (p) => { setPose(p); setReplay((n) => n + 1); }, reducedMotion: reduced });
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Character" description="Your desktop companion. It sits on your screen and stays out of the way." />
      {/* The pet's age and birthday card first (owner 2026-11-29: "bring that tile to top"). */}
      <div className="mb-4" data-testid="companion-top"><CompanionPanel onOpenProfile={() => document.getElementById("profile")?.scrollIntoView({ behavior: "smooth", block: "start" })} /></div>
      {/* The preview and its reactions stay in view while you pick a character or an outfit
          (owner 2026-11-24: "always I have to scroll up to see which one suits"; then: preview,
          reactions, then characters and outfits). Wide windows: a sticky column on the left.
          Narrow windows: a small sticky mirror above the choices. */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] [&_section]:mt-0 [&>*]:min-w-0">
        <div className="lg:sticky lg:top-4" data-testid="character-preview">
        <Panel className="flex flex-col items-center justify-between gap-5 p-6 lg:max-h-[calc(100svh-7rem)] lg:overflow-y-auto">
          {shownPack ? <PackPreview key={shownPack.id} pack={shownPack} /> : (
            <>
          <div className="grid min-h-72 w-full flex-1 place-items-center rounded-lg border bg-muted/40 [background-image:radial-gradient(circle_at_center,var(--border)_1px,transparent_1px)] [background-size:16px_16px]">
            <Bear key={`${pose}-${replay}`} pose={pose} wear={worn} animated className="size-56" />
          </div>
          <div className="flex w-full items-center justify-between">
            <div>
              <p className="text-sm font-semibold">Pluto the bear</p>
              <p className="text-xs text-muted-foreground">Default character</p>
            </div>
            <p className="text-xs text-muted-foreground">Pick a reaction to preview it</p>
          </div>
          <div className="w-full">
            <p className="mb-2 text-[13px] font-semibold">Reactions</p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3" role="group" aria-label="Preview pose">
              {BEAR_POSES.map((p) => (
                <Button key={p} size="sm" variant={p === pose ? "default" : "outline"} aria-pressed={p === pose} className="justify-start truncate" title={POSE_LABELS[p]}
                  onClick={() => { setPose(p); setReplay((n) => n + 1); }}>
                  {POSE_LABELS[p]}
                </Button>
              ))}
              <Button size="sm" variant="secondary" className="justify-start truncate" onClick={playBackTurn}>Back-turn shake</Button>
            </div>
          </div>
            </>
          )}
        </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
        <MiniMirror pack={shownPack} pose={pose} />
        <PetLibrary shown={shownPack ? shown : null} onShow={setPicked} />
        <InvitesPanel />
        {/* One preview on this page: the big one (or the mirror) already wears whatever you put on here. */}
        <WardrobePanel />
        <Panel className="divide-y px-5">
          <Row label="Show on desktop" hint="Hide the companion without quitting Pluto.">
            <Switch checked={visible ?? true} onCheckedChange={(v) => void setVisible(v)} aria-label="Show on desktop" />
          </Row>
          <Row label="Follow my pointer" hint="The pet walks along beside your mouse pointer, small and never under it, so it doesn't cover what you click. Off by default.">
            <Switch checked={follow ?? false} onCheckedChange={(v) => void setFollow(v)} aria-label="Follow my pointer" />
          </Row>
          <Row label="Throw it" hint="Let go while you move the pet fast and it slides on and bounces off the edges. It always ends on a screen. Off: it stays exactly where you let go.">
            <Switch checked={throws ?? true} onCheckedChange={(v) => void setThrows(v)} aria-label="Throw it" />
          </Row>
          <Row label="Stroll around now and then" hint={follow ? "Not while it follows your pointer." : "Every minute or so it takes a few steps to either side of its spot. It stands still while you focus, type, are on a call or point at it. Off by default."}>
            <Switch checked={wander ?? false} disabled={follow === true} onCheckedChange={(v) => void setWander(v)} aria-label="Stroll around now and then" />
          </Row>
          <Row label="Size" hint={follow ? "Small while it follows your pointer" : `${px} px on screen`}>
            <ToggleGroup type="single" disabled={follow === true} value={follow ? "S" : size ?? "M"} onValueChange={(v) => v && void setSize(v as "S" | "M" | "L")} aria-label="Size">
              <ToggleGroupItem value="S">S</ToggleGroupItem>
              <ToggleGroupItem value="M">M</ToggleGroupItem>
              <ToggleGroupItem value="L">L</ToggleGroupItem>
            </ToggleGroup>
          </Row>
          <Row label="Opacity" hint={`${opacity ?? 100}%`}>
            <Slider className="w-36" min={20} max={100} step={5} value={[opacity ?? 100]} onValueChange={([v]) => v !== undefined && void setOpacity(v)} aria-label="Opacity" />
          </Row>
          <Row label="Card when I hover the pet" hint="Today at a glance when you hover the pet. Off: the same facts (focus time left, the next task, the next reminder) come as a short bubble instead.">
            <Switch checked={hoverCard ?? true} onCheckedChange={(v) => void setHoverCard(v)} aria-label="Card when I hover the pet" />
          </Row>
          <Row label="Quiet on calls" hint="While the microphone is in use, the pet fades back and only reminders get through. Windows only for now.">
            <Switch checked={callMode.value ?? true} onCheckedChange={(v) => void callMode.set(v)} aria-label="Quiet on calls" />
          </Row>
          <Row label="Reminders wait during games" hint="While a game, film or presentation fills the screen, reminder notifications wait and arrive together when it ends.">
            <Switch checked={gameMode.value ?? true} onCheckedChange={(v) => void gameMode.set(v)} aria-label="Reminders wait during games" />
          </Row>
          <Row label="Get out of the way in full screen" hint="Hide while a game, a film, a presentation or a shared screen fills the display. The pet comes back by itself.">
            <Switch checked={hideFullscreen ?? true} onCheckedChange={(v) => void setHideFullscreen(v)} aria-label="Get out of the way in full screen" />
          </Row>
          <TabTantrumRow />
          <Row label="Always on top" hint="Keep the companion above other windows.">
            <Switch checked={onTop ?? true} onCheckedChange={(v) => void setOnTop(v)} aria-label="Always on top" />
          </Row>
          <Row
            label="Type along with me"
            hint="When you type in any app, it takes out a laptop and types too, and waits while a text box is open. Pluto only counts key presses (never which keys) and checks whether a text box is focused (never what is in it). Nothing is saved or sent. On macOS, allow Input Monitoring, and Accessibility for the text-box part."
          >
            <Switch checked={typing ?? false} onCheckedChange={(v) => void setTyping(v)} aria-label="Type along with me" />
          </Row>
        </Panel>

        <NudgeSettings />
        <ReactionsPanel />
        </div>
      </div>
      {/* The pet's profile lives here; yours is in Settings (owner 2026-12-03). */}
      <div id="profile" className="mt-6 scroll-mt-4" data-testid="character-profile">
        <PetSection />
      </div>
    </div>
  );
}

/** Narrow windows only: a small copy of the preview that stays at the top while you scroll the choices. */
function MiniMirror({ pack, pose }: { pack: PetPack | undefined; pose: BearPose }) {
  const worn = useWorn();
  const { data: sheet } = useQuery({ queryKey: ["pets", "sheet", pack?.id ?? ""], queryFn: () => ipc.petsSheet(pack?.id ?? ""), enabled: Boolean(pack), staleTime: Infinity });
  return (
    <div className="sticky top-0 z-10 flex items-center gap-3 rounded-xl border bg-card px-3 py-2 shadow-sm lg:hidden" aria-label="Preview while you choose" data-testid="character-mirror">
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted/40">
        {pack ? sheet && <SpritePet sheet={sheet} size={64} wear={worn} label={`${pack.display_name} (preview)`} />
          : <Bear pose={pose} wear={worn} animated className="size-14" />}
      </span>
      <p className="min-w-0 text-xs text-muted-foreground"><span className="block truncate text-sm font-semibold text-foreground">{pack?.display_name ?? "Pluto the bear"}</span>Stays here while you pick an outfit or character.</p>
    </div>
  );
}
