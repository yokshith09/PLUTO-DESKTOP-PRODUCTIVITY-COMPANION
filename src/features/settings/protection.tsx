import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { usePref } from "@/features/guide/usePref";
import { errorMessage, ipc, petSay } from "@/ipc";
import { notify } from "@/lib/notify";
import { Row } from "./parts";

/** For which database the recovery key was saved, or the message about it shown (its `id`). */
export const SAVED_PREF = "data.recovery_saved";
export const TOLD_PREF = "data.recovery_told";
const parseId = (raw: unknown) => (typeof raw === "string" ? raw : "");

const useProtection = () => useQuery({ queryKey: ["data-protection"], queryFn: ipc.dataProtection, staleTime: Infinity });

/** Settings › Data: whether the file on disk is encrypted, and the one thing only the person can do about it. */
export function ProtectionRow() {
  const { data } = useProtection();
  const saved = usePref(SAVED_PREF, parseId);
  if (!data || saved.loading) return null;
  if (!data.encrypted) return <Row label="Not encrypted" hint={data.reason} />;
  const done = saved.value === data.id;
  const save = async () => {
    try {
      if (!(await ipc.dataRecoverySave())) return;
      await saved.set(data.id);
      notify.info("Recovery key saved", { description: "Keep it somewhere else than on this computer." });
    } catch (e) {
      notify.error(errorMessage(e));
    }
  };
  return (
    <>
      <Row label="Encrypted on this computer" hint="Notes, tasks and everything else in Pluto’s database. A copied file or a stolen disk shows nothing without the key, which Windows keeps for your account.">
        <span className="text-xs text-muted-foreground">On</span>
      </Row>
      <Row
        label="Recovery key"
        hint={done
          ? "You saved one. You need it if this computer loses its own copy, for example after Windows is installed again."
          : "Not saved yet. If this computer loses its own copy, for example after Windows is installed again, this key is the only way to open your data. We can’t make you a new one."}
      >
        <Button variant={done ? "outline" : "default"} size="sm" onClick={() => void save()}>{done ? "Save again…" : "Save recovery key…"}</Button>
      </Row>
      {data.plain_copies > 0 && <Row label="Older readable copies" hint={`${data.plain_copies} could not be encrypted or removed from the data folder. Pluto tries again the next time it starts.`} />}
    </>
  );
}

/** Once per database: the pet says it is encrypted now and where the recovery key is. Not during the welcome. */
export function useRecoveryKeyHint(ready: boolean) {
  const { data } = useProtection();
  const saved = usePref(SAVED_PREF, parseId);
  const told = usePref(TOLD_PREF, parseId);
  const due = ready && data?.encrypted === true && !saved.loading && !told.loading && saved.value !== data.id && told.value !== data.id;
  const id = data?.id;
  useEffect(() => {
    if (!due || !id) return;
    const t = window.setTimeout(() => {
      void told.set(id);
      void petSay({ text: "Your notes and tasks are encrypted now. Save your recovery key: Settings, Your data.", pose: "wait", ms: 20_000, go: "page:settings" });
    }, 15_000);
    return () => window.clearTimeout(t);
  }, [due, id]); // `told` is new on every render; what decides is `due`
}
