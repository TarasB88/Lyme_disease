import { useMemo } from "react";
import { CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { TickData } from "@/lib/ticks";
import { ChartExportButton } from "@/components/dashboard/ChartExportButton";

const fmt = (value: number) => value.toLocaleString("uk-UA");
const tooltipStyle = { backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--foreground)", borderRadius: 8 };

export function TickActivityDashboard({ data }: { data: TickData }) {
  const rows = useMemo(() => data.activity.slice().sort((a, b) => a.year - b.year), [data.activity]);
  const durations = rows.filter((r) => r.seasonDays != null);
  const average = durations.length ? durations.reduce((sum, r) => sum + (r.seasonDays ?? 0), 0) / durations.length : null;
  const longest = durations.reduce<(typeof durations)[number] | null>((best, row) => !best || (row.seasonDays ?? 0) > (best.seasonDays ?? 0) ? row : best, null);
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2">
      <Kpi label="Середня тривалість сезону" value={average == null ? "—" : fmt(Math.round(average))} sub={average == null ? "днів" : "днів за роками з даними"} />
      <Kpi label="Найдовший сезон" value={longest?.seasonDays == null ? "—" : fmt(longest.seasonDays)} sub={longest ? String(longest.year) : "днів"} />
    </div>
    <section className="chart-panel space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="panel-title mb-0">Тривалість сезону активності кліщів</h2><ChartExportButton targetId="tick-activity-chart" fileName="Тривалість-сезону-активності-кліщів" /></div><p className="text-xs text-muted-foreground">Кількість днів за роками, для яких тривалість наведена у вихідній таблиці</p><div id="tick-activity-chart" className="tick-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={durations}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" /><XAxis dataKey="year" fontSize={11} /><YAxis allowDecimals={false} fontSize={11} /><Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${fmt(Number(v))} днів`, "Тривалість сезону"]} /><Line type="monotone" dataKey="seasonDays" name="Тривалість сезону" stroke="var(--chart-2)" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false}><LabelList dataKey="seasonDays" position="top" formatter={(value) => value == null ? "" : fmt(Number(value))} fontSize={10} fill="var(--foreground)" /></Line></LineChart></ResponsiveContainer></div></section>
    <section className="chart-panel space-y-3"><h2 className="panel-title">Початок і завершення сезону</h2><div className="overflow-auto"><Table><TableHeader><TableRow><TableHead>Рік</TableHead><TableHead>Дата першого нападу</TableHead><TableHead>Дата останнього нападу</TableHead><TableHead className="text-right">Тривалість, днів</TableHead></TableRow></TableHeader><TableBody>{rows.map((r) => <TableRow key={r.year}><TableCell>{r.year}</TableCell><TableCell>{r.firstAttackDate ?? "—"}</TableCell><TableCell>{r.lastAttackDate ?? "—"}</TableCell><TableCell className="text-right font-mono">{r.seasonDays == null ? "—" : fmt(r.seasonDays)}</TableCell></TableRow>)}</TableBody></Table></div></section>
    <p className="text-xs text-muted-foreground">Порожні значення залишені як «—». У джерелі для 2023 року наведено дату першого нападу, але немає дати останнього нападу та тривалості сезону.</p>
  </div>;
}

function Kpi({ label, value, sub }: { label: string; value: string | number; sub: string }) {
  return <div className="kpi gap-0 rounded-lg border bg-card p-4 text-center"><p className="text-[11px] font-bold uppercase">{label}</p><p className="mt-2 font-display text-2xl font-extrabold leading-none">{value}</p><p className="mt-1 text-xs text-muted-foreground">{sub}</p></div>;
}
