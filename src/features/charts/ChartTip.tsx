import type { ReactNode } from "react";

export interface TipRow { name: string; value: string; /** Colour class of the mark. */ cls?: string }

/** The details of one mark, beside it: the same on hover and with the arrow keys. `left` is 0 to 100 (%). */
export function ChartTip({ left, title, value, rows = [], note }: { left: number; title: string; value?: string; rows?: TipRow[]; note?: ReactNode }) {
  const at = Math.min(100, Math.max(0, left));
  return (
    // Shifted by its own width in the same proportion, so it never leaves the chart.
    <div role="status" data-testid="chart-tip" className="pointer-events-none absolute -top-1 z-20 w-max max-w-64 rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-lg"
      style={{ left: `${at}%`, transform: `translate(-${at}%, -100%)` }}>
      <p className="text-[11.5px] text-muted-foreground">{title}</p>
      {value && <p className="text-[14px] font-semibold">{value}</p>}
      {rows.length > 0 && (
        <ul className="mt-1 space-y-0.5">
          {rows.map((r) => (
            <li key={r.name} className="flex items-center gap-2 text-[12px]">
              {r.cls && <span aria-hidden className={`h-2.5 w-1 shrink-0 rounded-full ${r.cls}`} />}
              <span className="font-medium tabular-nums">{r.value}</span>
              <span className="min-w-0 truncate text-muted-foreground">{r.name}</span>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="mt-1 text-[11.5px] text-muted-foreground">{note}</p>}
    </div>
  );
}
