import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useUsageDays } from "@/hooks/usePluto";
import { ipc, type UsageDay, type UsagePart } from "@/ipc";
import { daysAgo, parseYmd } from "@/lib/dates";
import { sameClock, sameWeekdays } from "./usual";

/** A year of whole weeks, the most the heatmap shows. */
export const YEAR_WEEKS = 53;

/** Every recorded day of the last year, today up to now. */
export function useHistory(enabled: boolean) {
  const now = new Date();
  const from = daysAgo((YEAR_WEEKS - 1) * 7 + ((now.getDay() + 6) % 7), now).getTime();
  const { data, isPending } = useUsageDays(from, daysAgo(-1, now).getTime(), enabled);
  const byDate = useMemo(() => new Map<string, UsageDay>((data ?? []).map((d) => [d.date, d])), [data]);
  return { byDate, isPending: enabled && isPending };
}

/** The same weekday in the last four weeks, each up to this time of day. Looked up every five minutes. */
export function useUntilNow(enabled: boolean) {
  const now = new Date();
  now.setMinutes(now.getMinutes() - (now.getMinutes() % 5), 0, 0);
  const { data } = useQuery({
    queryKey: ["usage", "until", now.getTime()],
    queryFn: async () => new Map<string, UsagePart[]>(await Promise.all(sameWeekdays(now).map(async (day) => {
      const [from, to] = [parseYmd(day).getTime(), sameClock(day, now)];
      return [day, to > from ? (await ipc.usageSummary(from, to)).parts : []] as const;
    }))),
    enabled, placeholderData: keepPreviousData,
  });
  return data ?? null;
}
