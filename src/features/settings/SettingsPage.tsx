import { useBadgeOn } from "@/features/resources/ResourcesBadge";
import { PageHeader } from "@/features/shell/PageHeader";
import { mod } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { AccountSection } from "@/features/account/AccountSection";
import { HelpSection, YourProfile } from "@/features/guide/YourProfile";
import companyLogo from "@/assets/swayam-krushi-labs.png";
import { CREDIT } from "@/features/guide/content";
import { DataSection } from "./DataSection";
import { Row, Section } from "./parts";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useState } from "react";
import { notify } from "@/lib/notify";
import { Button } from "@/components/ui/button";
import { errorMessage, ipc } from "@/ipc";
import { GLOBAL_SHORTCUTS } from "./shortcuts";
import { ShortcutRow } from "./ShortcutRow";
import { ColourPicker } from "./ColourPicker";
import { useSetting } from "@/hooks/useTheme";
import { UpdatesSection } from "@/features/updates/UpdatesSection";

/** The main projects Pluto ships with and their licenses (About › Open-source software). */
const LICENSES: [string, string][] = [
  ["Tauri", "MIT or Apache-2.0"], ["Rust standard library", "MIT or Apache-2.0"], ["Tokio", "MIT"], ["rusqlite / SQLite", "MIT / public domain"],
  ["serde", "MIT or Apache-2.0"], ["chrono", "MIT or Apache-2.0"], ["tracing", "MIT"], ["React", "MIT"],
  ["TanStack Query", "MIT"], ["Radix UI", "MIT"], ["Tailwind CSS", "MIT"], ["lucide icons", "ISC"],
  ["dnd kit", "MIT"], ["react-markdown / remark-gfm", "MIT"], ["class-variance-authority", "Apache-2.0"], ["clsx, tailwind-merge", "MIT"],
];

export function SettingsPage({ initialTab = "main", onWhatsNew, onHelp }: { initialTab?: "main" | "profile"; onWhatsNew?: () => void; onHelp?: () => void } = {}) {
  const [theme, setTheme] = useSetting("general.theme");
  const [colour, setColour] = useSetting("general.colour");
  const [font, setFont] = useSetting("general.font_size");
  const [autostart, setAutostart] = useSetting("general.autostart");
  const [openGlobal] = useSetting("shortcuts.global_open");
  const [noteGlobal] = useSetting("shortcuts.global_new_note");
  const [petGlobal] = useSetting("shortcuts.global_pet");
  const [quickGlobal] = useSetting("shortcuts.global_quick");
  const [micGlobal] = useSetting("shortcuts.global_mic");
  const globals: Record<string, string | null | undefined> = { "shortcuts.global_open": openGlobal, "shortcuts.global_new_note": noteGlobal, "shortcuts.global_pet": petGlobal, "shortcuts.global_quick": quickGlobal, "shortcuts.global_mic": micGlobal };
  const [confirmReset, setConfirmReset] = useState(false);
  const [tab, setTab] = useState<"main" | "profile">(initialTab);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Settings" />
      {/* Two tabs again (owner 2026-12-04, as U-2 of 2026-11-03): the same settings, split. */}
      <div role="tablist" aria-label="Settings" className="flex gap-1 border-b">
        {([["main", "Main settings"], ["profile", "Profile"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={cn("-mb-px border-b-2 px-3.5 py-2.5 text-[13.5px] outline-none focus-visible:ring-2 focus-visible:ring-ring", tab === id ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {label}
          </button>
        ))}
      </div>
      {tab === "profile" ? (
      <div role="tabpanel" aria-label="Profile" className="space-y-6">
      <YourProfile />
      <AccountSection />
      <HelpSection onHelp={onHelp} />
      </div>
      ) : (
      <div role="tabpanel" aria-label="Main settings" className="space-y-6">
      <Section title="Appearance and start">
        <Row label="Theme" hint="System follows your operating system.">
          <ToggleGroup type="single" value={theme ?? "dark"} onValueChange={(v) => v && void setTheme(v as "system" | "light" | "dark")} aria-label="Theme">
            <ToggleGroupItem value="system">System</ToggleGroupItem>
            <ToggleGroupItem value="light">Light</ToggleGroupItem>
            <ToggleGroupItem value="dark">Dark</ToggleGroupItem>
          </ToggleGroup>
        </Row>
        <ColourPicker value={colour} onChange={(c) => void setColour(c)} />
        <Row label="Text size">
          <ToggleGroup type="single" value={font ?? "M"} onValueChange={(v) => v && void setFont(v as "S" | "M" | "L")} aria-label="Text size">
            <ToggleGroupItem value="S">Small</ToggleGroupItem>
            <ToggleGroupItem value="M">Default</ToggleGroupItem>
            <ToggleGroupItem value="L">Large</ToggleGroupItem>
          </ToggleGroup>
        </Row>
        <Row label="Open Pluto at login" hint="Starts quietly in the tray.">
          <Switch checked={autostart ?? false} onCheckedChange={(v) => void setAutostart(v)} aria-label="Open Pluto at login" />
        </Row>
        <ResourcesRow />
      </Section>
      <Section title="Keyboard shortcuts">
        {GLOBAL_SHORTCUTS.map((g) => (
          <ShortcutRow
            key={g.key} settingKey={g.key} label={g.label} fallback={g.fallback}
            taken={GLOBAL_SHORTCUTS.filter((o) => o.key !== g.key).map((o) => globals[o.key] ?? o.fallback).filter(Boolean)}
          />
        ))}
        {[
          [`${mod}+1 … 5`, "Today overview, Tasks, Notes, Time, Meetings"],
          [`${mod}+T / ${mod}+M`, "New task / new meeting"],
          [`${mod}+K`, "Quick Actions (on Notes: search notes)"],
          [`${mod}+N`, "New note (on Notes)"],
          [`${mod}+,`, "Settings"],
        ].map(([keys, what]) => (
          <Row key={keys} label={what ?? ""}><span className="rounded-md border bg-muted px-2 py-0.5 font-mono text-[12px]">{keys}</span></Row>
        ))}
      </Section>
      <UpdatesSection onWhatsNew={onWhatsNew} />
      <DataSection />
      <Section title="Advanced">
        {/* Log rows removed (FR-47, owner V2-07): logging stays on for bug reports, it is just not shown. */}
        <Row label="Reset settings" hint="Every setting on this page back to its default. Your notes, tasks, meetings and layout stay.">
          {confirmReset ? (
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setConfirmReset(false)}>Keep</Button>
              <Button size="sm" variant="destructive" onClick={() => void ipc.settingsReset().then(() => { setConfirmReset(false); notify.info("Settings are back to their defaults"); }, (e: unknown) => notify.error(errorMessage(e)))}>Reset</Button>
            </div>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setConfirmReset(true)}>Reset settings…</Button>
          )}
        </Row>
        <details className="py-3.5 text-[13px]">
          <summary className="cursor-pointer font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">About Pluto <span className="font-normal text-muted-foreground">· version {__APP_VERSION__}</span></summary>
          <p className="mt-2 text-xs text-muted-foreground">Your notes, tasks and reminders are stored only on this computer.</p>
          <p className="mt-2 text-xs text-muted-foreground">Pluto goes online by itself for three things at most: an anonymous count that it was open today, your calendar if you added its link, and the look for a new version if this version can update itself and you left that on under Updates. If you sign in, opening Profile also asks our server whether you still are.</p>
          <p className="mt-3 flex items-center gap-2 text-xs font-medium"><img src={companyLogo} alt="" width={22} height={22} className="rounded" />{CREDIT}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">Pluto: small companion, big universe. Made with care for people who want a calm place to plan their day.</p>
          <p className="mt-3 text-xs text-muted-foreground">Pluto is built on these projects, used under their licenses:</p>
          <ul className="mt-2 grid gap-x-6 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
            {LICENSES.map(([name, license]) => <li key={name}><span className="text-foreground">{name}</span> · {license}</li>)}
          </ul>
        </details>
      </Section>
      </div>
      )}
    </div>
  );
}

/** P5 item 4: the resources badge under the sidebar, off by default. */
function ResourcesRow() {
  const { on, set } = useBadgeOn();
  return (
    <Row label="Show system resources" hint="CPU, memory, disk and battery in their own tile on Today. Read every few seconds only while Pluto is on screen; nothing is kept or sent.">
      <Switch checked={on} onCheckedChange={(v) => void set(v)} aria-label="Show system resources" />
    </Row>
  );
}
