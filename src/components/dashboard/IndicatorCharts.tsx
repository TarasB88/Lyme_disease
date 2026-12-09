import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, LabelList, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { indicatorBasis, indicatorYears, type Indicator } from "@/lib/indicators";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChartExportButton } from "@/components/dashboard/ChartExportButton";

export type IndicatorMode = "structure" | "absolute" | "trend" | "combined";
const colors = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];
const number = (n: number) => n.toLocaleString("uk-UA", { maximumFractionDigits: 2 });
const tooltipStyle = { backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--foreground)", borderRadius: 8 };

export function IndicatorCharts({ group, data, allData, mode, ring }: { group: string; data: Indicator[]; allData: Indicator[]; mode: IndicatorMode; ring: boolean }) {
  const rows = data.filter((r) => r.group === group);
  const names = [...new Set(rows.map((r) => r.name))];
  const years = indicatorYears(rows);
  const [metricChoice, setMetric] = useState("");
  const [yearChoice, setYear] = useState("");
  const metric = names.includes(metricChoice) ? metricChoice : names[0] ?? "";
  const structureYear = years.includes(Number(yearChoice)) ? Number(yearChoice) : years.at(-1) ?? 0;
  const current = rows.filter((r) => r.year === structureYear);
  const basis = indicatorBasis(allData, group, structureYear);
  const unit = rows[0]?.unit ?? "%";
  const exportId = `indicator-chart-${encodeURIComponent(group)}`;
  const points = years.map((year) => {
    const point: Record<string, number | null> = { year };
    names.forEach((name, i) => { point[`count${i}`] = rows.find((r) => r.year === year && r.name === name)?.count ?? null; });
    const item = rows.find((r) => r.year === year && r.name === metric);
    point["count"] = item?.count ?? null;
    point["reported"] = item?.reportedValue ?? null;
    return point;
  });
  const structure = current.map((r) => ({ name: r.name, count: r.count, reportedValue: r.reportedValue }));
  if (basis.remainder > 0) structure.push({ name: "Не деталізовано в джерелі", count: basis.remainder, reportedValue: null });
  const canStructure = names.length > 1 && basis.validated;
  const actualMode = mode === "structure" && !canStructure ? "absolute" : mode;
  return <section className="chart-panel space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="panel-title mb-0 whitespace-normal">{group}</h2><ChartExportButton targetId={exportId} fileName={group} /></div>
    <div className="flex flex-wrap items-center gap-3">
      {mode === "structure" && <Select value={String(structureYear)} onValueChange={setYear}><SelectTrigger className="w-28" aria-label={`Рік структури: ${group}`}><SelectValue /></SelectTrigger><SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent></Select>}
      {mode === "combined" && names.length > 1 && <Select value={metric} onValueChange={setMetric}><SelectTrigger className="h-auto min-h-9 w-full whitespace-normal text-left" aria-label={`Показник: ${group}`}><SelectValue /></SelectTrigger><SelectContent>{names.map((name) => <SelectItem key={name} value={name} className="whitespace-normal">{name}</SelectItem>)}</SelectContent></Select>}
      <p className="text-xs text-muted-foreground">{mode === "structure" ? `${structureYear} · ${basis.label}${basis.denominator == null ? "" : ` · N = ${number(basis.denominator)}`}` : "Річні дані · Тернопільська область"}</p>
    </div>
    {mode === "structure" && !canStructure && <p className="text-xs text-muted-foreground">{names.length === 1 ? "Окремий показник не є структурою взаємовиключних категорій." : "Структуру не побудовано: відсотки не узгоджені з доступним знаменником."}</p>}
    <div id={exportId} className="h-80 min-w-0" aria-label={`Діаграма: ${group}`} data-testid="indicator-chart">
      <ResponsiveContainer width="100%" height="100%">
        {actualMode === "structure" ? <PieChart><Pie data={structure} dataKey="count" nameKey="name" innerRadius={ring ? 64 : 0} outerRadius={100} isAnimationActive={false}>{structure.map((r, i) => <Cell key={r.name} fill={colors[i % colors.length]} />)}</Pie><Tooltip contentStyle={tooltipStyle} formatter={(v, _name, item) => [`${number(Number(v))} осіб${item.payload?.reportedValue == null ? "" : ` · ${number(Number(item.payload.reportedValue))}%`}`, item.payload?.name ?? "Кількість"]} /><Legend wrapperStyle={{ fontSize: 11 }} /></PieChart>
          : actualMode === "combined" ? <ComposedChart data={points} margin={{ top: 22, right: 12, bottom: 8, left: 0 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" /><XAxis dataKey="year" fontSize={11} /><YAxis yAxisId="count" allowDecimals={false} fontSize={11} width={40} /><YAxis yAxisId="reported" orientation="right" fontSize={11} width={50} unit={unit === "%" ? "%" : ""} /><Tooltip contentStyle={tooltipStyle} /><Legend wrapperStyle={{ fontSize: 11 }} /><Bar isAnimationActive={false} yAxisId="count" dataKey="count" name="Кількість, осіб" fill="var(--chart-4)" maxBarSize={42}><LabelList dataKey="count" position="top" formatter={(value) => value == null ? "" : number(Number(value))} fontSize={10} fill="var(--foreground)" /></Bar><Line isAnimationActive={false} yAxisId="reported" dataKey="reported" name={`Частка, ${unit}`} stroke="var(--chart-1)" strokeWidth={2} connectNulls={false} dot={{ r: 3 }}><LabelList dataKey="reported" position="top" formatter={(value) => value == null ? "" : `${number(Number(value))}${unit === "%" ? "%" : ""}`} fontSize={10} fill="var(--foreground)" /></Line></ComposedChart>
          : actualMode === "trend" ? <LineChart data={points} margin={{ top: 22, right: 12, bottom: 8, left: 0 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" /><XAxis dataKey="year" fontSize={11} /><YAxis allowDecimals={false} width={40} fontSize={11} /><Tooltip contentStyle={tooltipStyle} /><Legend wrapperStyle={{ fontSize: 11 }} />{names.map((name, i) => <Line isAnimationActive={false} key={name} dataKey={`count${i}`} name={name} stroke={colors[i % colors.length]} strokeWidth={2} connectNulls={false} dot={{ r: 3 }}><LabelList dataKey={`count${i}`} position="top" formatter={(value) => value == null ? "" : number(Number(value))} fontSize={10} fill="var(--foreground)" /></Line>)}</LineChart>
          : <BarChart data={points} margin={{ top: 8, right: 12, bottom: 8, left: 0 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" /><XAxis dataKey="year" fontSize={11} /><YAxis allowDecimals={false} width={40} fontSize={11} /><Tooltip contentStyle={tooltipStyle} /><Legend wrapperStyle={{ fontSize: 11 }} />{names.map((name, i) => <Bar isAnimationActive={false} key={name} dataKey={`count${i}`} name={name} fill={colors[i % colors.length]} maxBarSize={40}><LabelList dataKey={`count${i}`} position="top" formatter={(value) => value == null ? "" : number(Number(value))} fontSize={10} fill="var(--foreground)" /></Bar>)}</BarChart>}
      </ResponsiveContainer>
    </div>
  </section>;
}