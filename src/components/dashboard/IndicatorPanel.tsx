import { useState } from "react";
import type { Indicator } from "@/lib/indicators";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function IndicatorPanel({ data, unavailable }: { data: Indicator[]; unavailable: boolean }) {
  const years = [...new Set(data.map((r) => r.year))].sort((a, b) => b - a);
  const [year, setYear] = useState(String(years[0] ?? ""));
  const selected = data.filter((r) => String(r.year) === year);
  const groups = [...new Set(selected.map((r) => r.group))];
  return <section className="chart-panel">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2 className="panel-title mb-0">Індикаторні показники</h2>
      {!!years.length && <Select value={year} onValueChange={setYear}><SelectTrigger className="w-28" aria-label="Рік індикаторних показників"><SelectValue /></SelectTrigger><SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent></Select>}
    </div>
    <p className="mb-4 text-xs text-muted-foreground">Річні обласні дані аркуша «Індикаторні» · 2016–2021. Помісячної та територіальної деталізації в джерелі немає; фільтри реєстру випадків не застосовуються.</p>
    {!selected.length ? <p className="py-6 text-sm text-muted-foreground">{unavailable ? "Не вдалося завантажити індикаторні показники." : "Індикаторні показники відсутні."}</p> : <div className="max-h-[520px] overflow-auto"><Table>
      <TableHeader><TableRow><TableHead>Показник</TableHead><TableHead className="text-right">Кількість</TableHead><TableHead className="text-right">Значення у джерелі</TableHead></TableRow></TableHeader>
      <TableBody>{groups.flatMap((group) => [<TableRow key={group} className="bg-secondary"><TableCell colSpan={3} className="font-semibold">{group}</TableCell></TableRow>, ...selected.filter((r) => r.group === group).map((r) => <TableRow key={`${group}-${r.name}`}><TableCell className="min-w-48 whitespace-normal">{r.name}</TableCell><TableCell className="text-right font-mono">{r.count}</TableCell><TableCell className="text-right font-mono">{r.reportedValue == null ? "—" : `${r.reportedValue} ${r.unit}`}</TableCell></TableRow>)])}</TableBody>
    </Table></div>}
  </section>;
}