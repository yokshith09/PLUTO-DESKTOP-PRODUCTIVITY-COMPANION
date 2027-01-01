import { useId, useState, type ReactNode } from "react";
import { ChartColumn, CircleHelp, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ChartTable { columns: string[]; rows: string[][] }

/** The same numbers as the chart, readable without it. The first column names the row. */
export function DataTable({ label, table }: { label: string; table: ChartTable }) {
  return (
    <div role="region" aria-label={`${label}, table`} tabIndex={0} className="max-h-80 overflow-auto rounded-lg border outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <table className="w-full text-[12.5px]">
        <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
          <tr className="border-b">{table.columns.map((c, i) => <th key={c} scope="col" className={cn("whitespace-nowrap px-3 py-2 font-medium", i > 0 && "text-right")}>{c}</th>)}</tr>
        </thead>
        <tbody className="divide-y">
          {table.rows.map((r, n) => (
            <tr key={`${r[0]}-${n}`}>
              {r.map((v, i) => i === 0
                ? <th key={i} scope="row" className="px-3 py-1.5 text-left font-medium">{v}</th>
                : <td key={i} className="px-3 py-1.5 text-right tabular-nums">{v}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * One chart that answers one question (FR-115): a plain sentence first, then the chart, "How to
 * read this", and the same numbers as a table.
 */
export function ChartCard({ title, sentence, how, table, action, className, children }: {
  title: string; sentence?: ReactNode; how: ReactNode; table?: ChartTable | undefined; action?: ReactNode; className?: string | undefined; children: ReactNode;
}) {
  const [help, setHelp] = useState(false);
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  const showTable = asTable && !!table;
  return (
    <section aria-label={title} className={cn("flex min-w-0 flex-col rounded-xl border bg-card", className)}>
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 px-5 pt-3.5">
        <h2 className="mr-auto text-[13px] font-semibold">{title}</h2>
        {action}
        <Button size="sm" variant="ghost" className="h-7 px-2 text-[12px] text-muted-foreground" aria-expanded={help} aria-controls={id} onClick={() => setHelp((v) => !v)}><CircleHelp className="size-3.5" />How to read this</Button>
        {table && (
          <Button size="sm" variant="ghost" className="h-7 px-2 text-[12px] text-muted-foreground" aria-pressed={showTable} aria-label={`${title} as a table`} onClick={() => setAsTable((v) => !v)}>
            {showTable ? <ChartColumn className="size-3.5" /> : <Table2 className="size-3.5" />}{showTable ? "Chart" : "Table"}
          </Button>
        )}
      </header>
      <div className="flex min-h-0 flex-1 flex-col px-5 pb-5 pt-1.5">
        {sentence && <p className="max-w-[75ch] text-[14px] leading-relaxed">{sentence}</p>}
        <div id={id} hidden={!help} className="mt-2 max-w-[75ch] rounded-lg bg-muted px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted-foreground">{how}</div>
        <div className="mt-4 flex min-h-0 flex-1 flex-col">{showTable ? <DataTable label={title} table={table} /> : children}</div>
      </div>
    </section>
  );
}
