import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage, ipc } from "@/ipc";
import { onCommand } from "@/ipc/transport";
import { notify } from "@/lib/notify";

const VAULT = ["vault"] as const;
export const LOCKED = "vault-locked";

/**
 * The vault's state, the names in it, and `run`: do something, refresh, and say so if it didn't
 * work. Values are never part of this: a query keeps what it gets, and a value must not be kept.
 */
export function useVault() {
  const qc = useQueryClient();
  const { data: status, error } = useQuery({ queryKey: [...VAULT, "status"], queryFn: ipc.vaultStatus });
  const { data: credentials } = useQuery({ queryKey: [...VAULT, "credentials"], queryFn: ipc.credentialList });
  useEffect(() => onCommand((c) => { if (c === LOCKED) void qc.invalidateQueries({ queryKey: VAULT }); }), [qc]);
  const refresh = () => qc.invalidateQueries({ queryKey: VAULT });
  const run = async (work: Promise<unknown>): Promise<boolean> => {
    try {
      await work;
      return true;
    } catch (e) {
      notify.error(errorMessage(e));
      return false;
    } finally {
      await refresh();
    }
  };
  return { status, error, credentials: credentials ?? [], loaded: credentials !== undefined, run, refresh };
}
