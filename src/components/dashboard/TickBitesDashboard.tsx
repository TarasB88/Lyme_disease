import { useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, LabelList, Line, LineChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TickData } from "@/lib/ticks";
import { ChartExportButton } from "@/components/dashboard/ChartExportButton";

const MONTHS = ["січ", "лют", "бер", "кві", "тра", "чер", "лип", "сер", "вер", "жов", "лис", "гру"];
const fmt = (value: number) => value.toLocaleString("uk-UA");
const tooltipStyle = { backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--foreground)", borderRadius: 8 };

export function TickBitesDashboard({ data }: { data: TickData }) {
  const years = data.biteYears.map((r) => r.year).sort((a, b) => a - b);
  const latestAvailableYear = years.length ? Math.max(...years) : undefined;
  const [selectedYear, setSelectedYear] = useState(String(latestAvailableYear ?? "all"));
  const previousLatestYear = useRef(latestAvailableYear);
  useEffect(() => {
    if (latestAvailableYear !== undefined && latestAvailableYear !== previousLatestYear.current) {
      setSelectedYear((current) => current === String(previousLatestYear.current) ? String(latestAvailableYear) : current);
      previousLatestYear.current = latestAvailableYear;
    }
  }, [latestAvailableYear]);
  const isAllYears = selectedYear === "all";
  const year = !isAllYears && years.includes(Number(selectedYear)) ? Number(selectedYear) : latestAvailableYear;
  const monthly = useMemo(() => {
    if (!isAllYears) return data.bites.filter((r) => r.year === year).sort((a, b) => a.monthIndex - b.monthIndex);
    return MONTHS.map((month, monthIndex) => ({
      year: 0,
      month: month.toLocaleLowerCase("uk"),
      monthIndex,
      count: data.bites.filter((row) => row.monthIndex === monthIndex).reduce((sum, row) => sum + row.count, 0),
    })).filter((row) => data.bites.some((bite) => bite.monthIndex === row.monthIndex));
  }, [data.bites, isAllYears, year]);
  const annual = useMemo(() => data.biteYears.slice().sort((a, b) => a.year - b.year), [data.biteYears]);
  // Calculate each month's mean only from years with an actual numeric observation.
  // Blank source cells are excluded rather than treated as zero.
  const annualAveragePerMonth = useMemo(() => {
    const totals = isAllYears
      ? annual.map((row) => row.total)
      : annual.filter((row) => row.year === year).map((row) => row.total);
    return totals.length ? totals.reduce((sum, total) => sum + total, 0) / totals.length / 12 : null;
  }, [annual, isAllYears, year]);
  const monthlyRadar = useMemo(() => MONTHS.map((label, monthIndex) => {
    const observations = data.bites.filter((row) => row.monthIndex === monthIndex);
    const mean = observations.length
      ? observations.reduce((sum, row) => sum + row.count, 0) / observations.length
      : null;
    const selected = isAllYears ? null : monthly.find((row) => row.monthIndex === monthIndex)?.count ?? null;
    return { month: label, selectedYear: selected, multiYearMean: mean, annualAverage: annualAveragePerMonth };
  }), [data.bites, isAllYears, monthly, annualAveragePerMonth]);
  const maxMonth = monthly.reduce((max, row) => row.count > max.count ? row : max, { month: "—", count: 0 });
  const latest = annual.at(-1);
  const selectedLabel = isAllYears ? "Усі роки" : String(year ?? "—");

  return <div className="space-y-4">
    <section className="chart-panel flex flex-wrap items-center justify-between gap-3 py-3">
      <div><h2 className="panel-title">Період спостереження</h2><p className="text-xs text-muted-foreground">Оберіть рік або перегляньте сумарні дані за всі роки</p></div>
      <Select value={selectedYear} onValueChange={setSelectedYear}>
        <SelectTrigger className="w-36" aria-label="Фільтр за роками"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Усі роки</SelectItem>
          {years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
        </SelectContent>
      </Select>
    </section>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <Kpi label="Останній рік у джерелі" value={latest?.year ?? "—"} sub="рік з місячними даними" />
      <Kpi label="Кількість за останній рік" value={latest ? fmt(latest.total) : "—"} sub="за підсумком таблиці" />
      <Kpi label={isAllYears ? "Найбільше за місяць (усі роки)" : "Найбільше за місяць"} value={fmt(maxMonth.count)} sub={maxMonth.month} />
    </div>
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
    <section className="chart-panel space-y-3 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="panel-title">Динаміка присмоктувань за роками</h2><p className="text-xs text-muted-foreground">Річні підсумки з аркуша «Присмоктування кліщів» · незалежно від вибраного фільтра</p></div><ChartExportButton targetId="tick-bites-annual-chart" fileName="Динаміка-присмоктувань-за-роками" /></div>
      <div id="tick-bites-annual-chart" className="tick-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={annual}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" /><XAxis dataKey="year" fontSize={11} /><YAxis allowDecimals={false} fontSize={11} /><Tooltip contentStyle={tooltipStyle} formatter={(v) => [fmt(Number(v)), "Присмоктування"]} /><Line type="monotone" dataKey="total" name="Усього" stroke="var(--chart-1)" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false}><LabelList dataKey="total" position="top" formatter={(value) => value == null ? "" : fmt(Number(value))} fontSize={10} fill="var(--foreground)" /></Line></LineChart></ResponsiveContainer></div>
    </section>
    <section className="chart-panel space-y-3 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="panel-title">Сезонний профіль присмоктувань</h2><p className="text-xs text-muted-foreground">{isAllYears ? "Середнє значення для кожного календарного місяця за всі роки з наявними даними" : `Пелюсткова діаграма: ${year} рік порівнюється із середнім значенням для кожного календарного місяця за всі роки`}</p></div><ChartExportButton targetId="tick-bites-seasonal-chart" fileName="Сезонний-профіль-присмоктувань" /></div>
      <div id="tick-bites-seasonal-chart" className="tick-chart"><ResponsiveContainer width="100%" height="100%"><RadarChart data={monthlyRadar} outerRadius="72%"><PolarGrid stroke="var(--border)" /><PolarAngleAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} /><PolarRadiusAxis angle={90} domain={[0, "auto"]} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} allowDecimals={false} /><Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [value == null ? "Немає даних" : fmt(Number(value)), name === "selectedYear" ? String(year ?? "Вибраний рік") : name === "annualAverage" ? "Середнє за рік (на місяць)" : "Середнє за календарний місяць"]} /><Legend formatter={(value) => value === "selectedYear" ? String(year ?? "Вибраний рік") : value === "annualAverage" ? "Середнє за рік" : "Середнє за календарний місяць"} />{!isAllYears && <Radar name="selectedYear" dataKey="selectedYear" stroke="var(--chart-3)" fill="var(--chart-3)" fillOpacity={0.22} connectNulls={false} />}<Radar name="multiYearMean" dataKey="multiYearMean" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.12} connectNulls={false} /><Radar name="annualAverage" dataKey="annualAverage" stroke="var(--chart-2)" fill="none" strokeDasharray="5 4" strokeWidth={2} connectNulls={false} /></RadarChart></ResponsiveContainer></div>
      <p className="text-xs text-muted-foreground">Суцільні значення — середнє для відповідного календарного місяця за всі роки; пунктир — середньомісячний рівень за рік (річний підсумок ÷ 12). Порожні клітинки не враховуються як нуль.</p>
    </section>
    </div>
    <section className="chart-panel space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="panel-title">Розподіл за місяцями</h2><p className="text-xs text-muted-foreground">{isAllYears ? "Сумарні місячні значення за всі роки" : `Місячні значення за ${year} рік`}</p></div><ChartExportButton targetId="tick-bites-monthly-chart" fileName="Розподіл-присмоктувань-за-місяцями" /></div>
      <div id="tick-bites-monthly-chart" className="tick-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={monthly}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" /><XAxis dataKey="monthIndex" tickFormatter={(m) => MONTHS[Number(m)]} fontSize={11} /><YAxis allowDecimals={false} fontSize={11} /><Tooltip contentStyle={tooltipStyle} formatter={(v) => [fmt(Number(v)), isAllYears ? "Усього за всі роки" : "Присмоктування"]} /><Bar dataKey="count" name="Кількість" fill="var(--chart-3)" radius={[4, 4, 0, 0]} maxBarSize={38} isAnimationActive={false}><LabelList dataKey="count" position="top" formatter={(value) => value == null ? "" : fmt(Number(value))} fontSize={10} fill="var(--foreground)" /></Bar></BarChart></ResponsiveContainer></div>
      <div className="overflow-auto"><Table><TableHeader><TableRow><TableHead>Місяць</TableHead><TableHead className="text-right">{isAllYears ? "Усього за всі роки" : "Кількість"}</TableHead></TableRow></TableHeader><TableBody>{monthly.map((r) => <TableRow key={r.monthIndex}><TableCell>{MONTHS[r.monthIndex].replace(/^./, (letter) => letter.toLocaleUpperCase("uk"))}</TableCell><TableCell className="text-right font-mono">{fmt(r.count)}</TableCell></TableRow>)}</TableBody></Table></div>
    </section>
    <section className="chart-panel space-y-3"><h2 className="panel-title">Річні підсумки</h2><div className="overflow-auto"><Table><TableHeader><TableRow><TableHead>Рік</TableHead><TableHead className="text-right">Усього присмоктувань</TableHead></TableRow></TableHeader><TableBody>{annual.map((r) => <TableRow key={r.year}><TableCell>{r.year}</TableCell><TableCell className="text-right font-mono">{fmt(r.total)}</TableCell></TableRow>)}</TableBody></Table></div></section>
    <p className="text-xs text-muted-foreground">{isAllYears ? "У режимі «Усі роки» місячні значення підсумовуються окремо для кожного календарного місяця." : `Відображаються місячні дані за ${selectedLabel}. Порожні клітинки не трактуються як нуль.`} Річний графік і таблиця показують повний часовий ряд.</p>
  </div>;
}

function Kpi({ label, value, sub }: { label: string; value: string | number; sub: string }) {
  return <div className="kpi gap-0 rounded-lg border bg-card p-4 text-center"><p className="text-[11px] font-bold uppercase">{label}</p><p className="mt-2 font-display text-3xl font-extrabold leading-none">{value}</p><p className="mt-1 text-xs text-muted-foreground">{sub}</p></div>;
}
