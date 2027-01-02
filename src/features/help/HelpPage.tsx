import { useState } from "react";
import { ChevronRight, Copy, Mail, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GUIDE, HELP_MAIL } from "@/features/guide/content";
import { PageHeader, Panel } from "@/features/shell/PageHeader";
import type { Page } from "@/features/shell/Sidebar";
import { useStudentPack } from "@/features/student/useStudent";
import { errorMessage, ipc } from "@/ipc";
import { notify } from "@/lib/notify";
import { ANSWERS, matches, type Answer } from "./answers";

/** Opens the person's own email app. Only the version is filled in. */
export const writeToUs = () =>
  void ipc.openUrl(`mailto:${HELP_MAIL}?subject=${encodeURIComponent(`Pluto ${__APP_VERSION__}`)}`).catch((e: unknown) => notify.error(errorMessage(e)));

/** Help inside Pluto: what goes wrong, how things work, and how to reach us. Needs no connection. */
export function HelpPage({ onPage, onProfile }: { onPage: (p: Page) => void; onProfile: () => void }) {
  const [words, setWords] = useState("");
  const student = useStudentPack();
  const search = words.trim();
  const guide: Answer[] = GUIDE.filter((g) => student || !g.studentOnly).map((g) => ({ id: g.id, q: g.title, a: g.body }));
  const groups = [...ANSWERS, { title: "How things work", items: guide }]
    .map((g) => ({ ...g, items: g.items.filter((i) => !search || matches(search, i.q, i.a)) }))
    .filter((g) => g.items.length > 0);
  const copy = () =>
    void navigator.clipboard.writeText(HELP_MAIL).then(() => notify.success("Address copied."), () => notify.error("Couldn't copy the address."));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Help" description="Short answers to what goes wrong most often." />
      <div className="relative mb-6">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" value={words} onChange={(e) => setWords(e.target.value)} aria-label="Search help" placeholder="Search, for example “diary password”" className="h-10 pl-9" />
      </div>

      <div className="space-y-6">
        {groups.map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h2 className="mb-2 px-1 text-xs font-medium text-muted-foreground">{g.title}</h2>
            <Panel className="divide-y">
              {g.items.map(({ id, q, a, go, profile }) => (
                // A new key when the search changes, so answers open and close with it.
                <details key={`${id}${search ? "-found" : ""}`} open={search !== "" && groups.length === 1 && g.items.length === 1} className="group px-5 text-[13px]">
                  <summary className="-mx-2 flex cursor-pointer list-none items-center gap-3 rounded-md px-2 py-3.5 font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">{q}</span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none" />
                  </summary>
                  <div className="pb-4 pr-7">
                    <p className="leading-relaxed text-muted-foreground">{a}</p>
                    {go && <Button size="sm" variant="secondary" className="mt-3" onClick={() => (profile ? onProfile() : onPage(go.page))}>{go.label}</Button>}
                  </div>
                </details>
              ))}
            </Panel>
          </section>
        ))}
        {groups.length === 0 && <p className="px-1 text-[13px] text-muted-foreground">Nothing here about “{search}”. Write to us and we will help.</p>}

        <section aria-label="Write to us">
          <h2 className="mb-2 px-1 text-xs font-medium text-muted-foreground">Write to us</h2>
          <Panel className="space-y-3 p-5 text-[13px]">
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-auto select-text font-medium">{HELP_MAIL}</p>
              <Button size="sm" variant="secondary" onClick={copy}><Copy aria-hidden /> Copy address</Button>
              <Button size="sm" onClick={writeToUs}><Mail aria-hidden /> Email us</Button>
            </div>
            <p className="text-muted-foreground">Say what you did, what you expected and what happened, and whether you use Windows or a Mac. Your version, {__APP_VERSION__}, is already in the subject. Pluto adds nothing else.</p>
            <p className="text-muted-foreground"><b className="font-medium text-foreground">Please don't send</b> your pluto.db file, an export, passwords, codes, keys or card numbers. We never need them and will never ask for them.</p>
          </Panel>
        </section>
      </div>
    </div>
  );
}
