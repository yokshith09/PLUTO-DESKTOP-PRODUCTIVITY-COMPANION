import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ipc, onUpdate } from "@/ipc";

export const UPDATE_KEY = ["update"] as const;
const LATER_KEY = ["update", "later"] as const;

/** What Pluto knows about a newer version, kept fresh by the shell. */
export function useUpdate() {
  const qc = useQueryClient();
  const { data: status } = useQuery({ queryKey: UPDATE_KEY, queryFn: ipc.updateStatus, staleTime: Infinity });
  useEffect(() => onUpdate((s) => qc.setQueryData(UPDATE_KEY, s)), [qc]);
  // "Later" is about this version and lasts until Pluto's window is opened again.
  const { data: later } = useQuery<string | null>({ queryKey: LATER_KEY, queryFn: () => null, enabled: false, initialData: null, gcTime: Infinity });
  return {
    status,
    later: !!status?.version && later === status.version,
    putOff: () => qc.setQueryData(LATER_KEY, status?.version ?? null),
  };
}
