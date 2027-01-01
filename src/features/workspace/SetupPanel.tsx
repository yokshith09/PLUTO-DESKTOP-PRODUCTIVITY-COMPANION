import { EnvPanel } from "./EnvPanel";
import { Software } from "./Software";
import { Steps } from "./Steps";
import { SuggestBar } from "./SuggestBar";

/** A project's Setup tab (P5e): what it needs on a computer, the steps to get it going, and its environment. */
export function SetupPanel({ project, folder }: { project: string; folder: string | null }) {
  return (
    <div className="space-y-4">
      <SuggestBar project={project} folder={folder} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Steps project={project} />
        <Software project={project} />
      </div>
      <EnvPanel project={project} folder={folder} />
    </div>
  );
}
