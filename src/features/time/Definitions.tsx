import { BookOpen } from "lucide-react";
import { Fold } from "@/features/shell/Fold";

/** What the words and numbers on this page mean. The limits are the ones in the core (usage.rs). */
const TERMS: [string, string][] = [
  ["On the computer", "An app is in front, the screen is unlocked, and you used the keyboard or mouse in the last 10 minutes. The part in progress is included."],
  ["Away", "After 10 minutes without keyboard or mouse Pluto stops counting, and takes those 10 minutes off again. A film, a call or a presentation keeps counting without input, for up to 2 hours."],
  ["Focused", "Time the focus timer ran, without breaks and pauses. Nothing else counts as focus."],
  ["App switch", "Another app came to the front. The first app after being away for 10 minutes or more is not a switch."],
  ["Longest stretch", "The longest time in one app. A look at something else for under a minute doesn’t end it."],
  ["Category", "Coding, Design, Research, Communication, Notes, Entertainment or Other. Pluto suggests one from the name; you can change it. Time in a browser goes to the category of the site."],
  ["Usual", "The average of your own last four weeks, for the same weekday or the same part of the week, up to the same time of day. It needs at least two of them, and is never compared with other people."],
  ["Not counted", "Moments under 2 seconds, and anything past 12 hours in one app without a change."],
  ["Never recorded", "Window titles, full web addresses, the sites in private windows, what you type, the lock screen, and the apps and sites you left out in tracking settings."],
  ["Kept", "On this computer only, for 400 days. You can delete it any time in tracking settings."],
];

export function Definitions() {
  return (
    <Fold title="What the numbers mean" summary="On the computer, away, focused, usual, and what is never recorded" icon={<BookOpen className="size-4" />}>
      <dl className="grid gap-x-8 gap-y-3 p-5 text-[13px] md:grid-cols-2">
        {TERMS.map(([term, text]) => <div key={term}><dt className="font-medium">{term}</dt><dd className="mt-0.5 max-w-[65ch] leading-relaxed text-muted-foreground">{text}</dd></div>)}
      </dl>
    </Fold>
  );
}
