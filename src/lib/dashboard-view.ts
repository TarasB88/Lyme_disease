import type { communityTable, monthlySeries } from "./cases";
import type { seasonalForecast } from "./epi";

export type CommunityRow = ReturnType<typeof communityTable>[number];
export type CommunitySort = "community" | "district" | "total" | "medianAge";

export function communityView(rows: CommunityRow[], query: string, sort: CommunitySort, ascending: boolean) {
  const text = query.trim().toLocaleLowerCase("uk");
  return rows.filter((row) => row.community.toLocaleLowerCase("uk").includes(text)).sort((a, b) => {
    const av = a[sort], bv = b[sort];
    if (av === null) return bv === null ? 0 : 1;
    if (bv === null) return -1;
    const delta = typeof av === "string" && typeof bv === "string" ? av.localeCompare(bv, "uk") : Number(av) - Number(bv);
    return (ascending ? delta : -delta) || a.community.localeCompare(b.community, "uk");
  });
}

type ChartPoint = { month: string; total?: number; forecast?: number; band?: [number, number] };

export function forecastChartData(series: ReturnType<typeof monthlySeries>, forecast: ReturnType<typeof seasonalForecast>, enabled: boolean): ChartPoint[] {
  if (!enabled) return series;
  const last = series.at(-1)?.month ?? "";
  return [...series, ...forecast.filter((p) => p.month > last).map((p) => ({ month: p.month, forecast: p.forecast, band: [p.lo, p.hi] as [number, number] }))];
}