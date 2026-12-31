import { useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage, ipc } from "@/ipc";
import { notify } from "@/lib/notify";

const setupKey = (project: string) => ["workspace", "setup", project] as const;
export const checkKey = (project: string) => ["workspace", "check", project] as const;

/** A project's setup, and `run`: do something to it, refresh, and say so if it didn't work. */
export function useSetup(project: string) {
  const qc = useQueryClient();
  const { data, error } = useQuery({ queryKey: setupKey(project), queryFn: () => ipc.setupGet(project) });
  const run = async (work: Promise<unknown>, tools = false): Promise<boolean> => {
    try {
      await work;
      await qc.invalidateQueries({ queryKey: setupKey(project) });
      if (tools) await qc.invalidateQueries({ queryKey: checkKey(project) });
      return true;
    } catch (e) {
      notify.error(errorMessage(e));
      return false;
    }
  };
  return { setup: data, error, run };
}
