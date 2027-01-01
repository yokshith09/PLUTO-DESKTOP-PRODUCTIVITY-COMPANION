import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useVault } from "./useVault";

/** Opens the vault, with how many credentials are due to be changed. */
export function VaultButton({ onOpen }: { onOpen: () => void }) {
  const due = useVault().credentials.filter((c) => c.due).length;
  return (
    <Button variant="outline" onClick={onOpen}>
      <KeyRound />Vault
      {due > 0 && <span className="rounded-md bg-primary/15 px-1.5 text-[11px] font-medium tabular-nums leading-5" aria-label={`${due} to change`}>{due}</span>}
    </Button>
  );
}
