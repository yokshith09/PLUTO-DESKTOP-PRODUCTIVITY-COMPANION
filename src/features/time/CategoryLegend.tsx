import { cn } from "@/lib/utils";
import { categoryStyle } from "./categories";

/** Which colour is which category. */
export function CategoryLegend({ categories, className }: { categories: string[]; className?: string }) {
  return (
    <ul aria-label="Colours" className={cn("flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground", className)}>
      {categories.map((c) => <li key={c} className="flex items-center gap-1.5"><span aria-hidden className={cn("size-2.5 rounded-[3px]", categoryStyle(c).bar)} />{c}</li>)}
    </ul>
  );
}
