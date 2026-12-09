import { useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, LineChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { ChartExportButton } from "@/components/dashboard/ChartExportButton";
import { TopicGuidance } from "@/components/dashboard/TopicGuidance";
import { formatEpiNumber, forecastAnnualIndicator, type IncidenceYear } from "@/lib/incidence";

const tooltipStyle = { backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--foreground)", borderRadius: 8 };
const pct = (v: number | null) => v == null ? "—" : `${v > 0 ? "+" : ""}${formatEpiNumber(v)}%`;
const changeBetween = (first: number | null | undefined, last: number | null | undefined) =>
  first == null || last == null || first === 0 ? null : ((last - first) / Math.abs(first)) * 100;
const trendText = (change: number | null) => {
  if (change == null) return "недостатньо даних для оцінки динаміки";
  if (change > 0) return `збільшення у ${formatEpiNumber(1 + change / 100, 2)} раза`;
  if (change < 0) {
    const remainingRatio = 1 + change / 100;
    return remainingRatio <= 0
      ? "зниження до нульового рівня"
      : `зменшення у ${formatEpiNumber(1 / remainingRatio, 2)} раза`;
  }
  return "без змін";
};

function Panel({ title, children, note, exportId }: { title: string; children: ReactNode; note?: string; exportId?: string }) {
  return <section className="chart-panel space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="panel-title mb-0">{title}</h2>{exportId && <ChartExportButton targetId={exportId} fileName={title} />}</div>{children}{note && <p className="text-xs text-muted-foreground">{note}</p>}</section>;
}

export function IncidenceDashboard({ data }: { data: IncidenceYear[] }) {
  const years = useMemo(() => data.map((r) => r.year), [data]);
  const [selected, setSelected] = useState<number[]>([]);
  const [showAbsoluteForecast, setShowAbsoluteForecast] = useState(false);
  const [showRateForecast, setShowRateForecast] = useState(false);
  const [absoluteForecastWindow, setAbsoluteForecastWindow] = useState<5 | 15>(5);
  const [rateForecastWindow, setRateForecastWindow] = useState<5 | 15>(5);
  const rows = useMemo(() => data.filter((r) => !selected.length || selected.includes(r.year)), [data, selected]);
  const latest = rows.at(-1);
  const latestTickCount = [...rows].reverse().find((r) => r.tickCount != null);
  const latestInfectedShare = [...rows].reverse().find((r) => r.infectedTicksPct != null);
  const trend = rows.map((r) => ({ ...r, ukraineRateValue: r.ukraineRate, oblastRateValue: r.oblastRate }));
  // Forecast horizon is anchored to the latest year with actual Lyme incidence data.
  // Population-only or entomological-only rows must not shift the forecast year.
  const forecastBaseRows = useMemo(
    () => data
      .filter((row) => [row.ukraineCases, row.ukraineRate, row.oblastCases, row.oblastRate]
        .some((value) => value != null && Number.isFinite(value)))
      .sort((a, b) => a.year - b.year),
    [data],
  );
  const absoluteForecastRows = forecastBaseRows.slice(-absoluteForecastWindow);
  const rateForecastRows = forecastBaseRows.slice(-rateForecastWindow);
  const latestObservedYear = forecastBaseRows.length ? forecastBaseRows[forecastBaseRows.length - 1].year : null;
  const forecastYears = latestObservedYear == null ? [] : [1, 2, 3].map((offset) => latestObservedYear + offset);
  const forecastYear = forecastYears[0] ?? null;
  const forecastEndYear = forecastYears.at(-1) ?? null;
  const projections = useMemo(() => forecastYears.map((year) => ({
    year,
    ukraineCases: forecastAnnualIndicator(absoluteForecastRows, "ukraineCases", year, absoluteForecastWindow),
    oblastCases: forecastAnnualIndicator(absoluteForecastRows, "oblastCases", year, absoluteForecastWindow),
    ukraineRate: forecastAnnualIndicator(rateForecastRows, "ukraineRate", year, rateForecastWindow),
    oblastRate: forecastAnnualIndicator(rateForecastRows, "oblastRate", year, rateForecastWindow),
  })), [absoluteForecastRows, rateForecastRows, absoluteForecastWindow, rateForecastWindow, latestObservedYear]);
  const hasUkraineCasesForecast = projections.some((point) => point.ukraineCases != null);
  const hasOblastCasesForecast = projections.some((point) => point.oblastCases != null);
  const hasUkraineRateForecast = projections.some((point) => point.ukraineRate != null);
  const hasOblastRateForecast = projections.some((point) => point.oblastRate != null);
  const buildForecastChartData = (enabled: boolean, metric: "absolute" | "rate") => {
    const historicalRows = enabled
      ? forecastBaseRows.map((row) => ({ ...row, ukraineRateValue: row.ukraineRate, oblastRateValue: row.oblastRate }))
      : trend;
    const result = historicalRows.map((row) => ({
      ...row,
      forecastUkraineCases: null as number | null,
      forecastOblastCases: null as number | null,
      forecastBarUkraineCases: null as number | null,
      forecastBarOblastCases: null as number | null,
      forecastUkraineRate: null as number | null,
      forecastOblastRate: null as number | null,
    }));
    if (!enabled || !projections.length) return result;

    const isAbsolute = metric === "absolute";
    const connectForecast = (
      source: "ukraineCases" | "oblastCases" | "ukraineRate" | "oblastRate",
      target: "forecastUkraineCases" | "forecastOblastCases" | "forecastUkraineRate" | "forecastOblastRate",
    ) => {
      const index = result.reduce((last, row, current) => row[source] != null ? current : last, -1);
      if (index >= 0) result[index][target] = result[index][source];
    };

    if (isAbsolute) {
      connectForecast("ukraineCases", "forecastUkraineCases");
      connectForecast("oblastCases", "forecastOblastCases");
    } else {
      connectForecast("ukraineRate", "forecastUkraineRate");
      connectForecast("oblastRate", "forecastOblastRate");
    }

    for (const projection of projections) {
      result.push({
        year: projection.year,
        ukrainePopulationThousands: null, oblastPopulation: null,
        ukraineCases: null, ukraineRate: null, ukraineChangePct: null,
        oblastCases: null, oblastRate: null, oblastChangePct: null,
        tickCount: null, tickCountChangePct: null, infectedTicksPct: null, infectedTicksChangePct: null,
        ukraineRateValue: null, oblastRateValue: null,
        forecastUkraineCases: isAbsolute ? projection.ukraineCases : null,
        forecastOblastCases: isAbsolute ? projection.oblastCases : null,
        forecastBarUkraineCases: isAbsolute ? projection.ukraineCases : null,
        forecastBarOblastCases: isAbsolute ? projection.oblastCases : null,
        forecastUkraineRate: isAbsolute ? null : projection.ukraineRate,
        forecastOblastRate: isAbsolute ? null : projection.oblastRate,
      });
    }
    return result;
  };
  const absoluteChartData = useMemo(
    () => buildForecastChartData(showAbsoluteForecast, "absolute"),
    [trend, forecastBaseRows, showAbsoluteForecast, projections],
  );
  const rateChartData = useMemo(
    () => buildForecastChartData(showRateForecast, "rate"),
    [trend, forecastBaseRows, showRateForecast, projections],
  );
  const oblastCasesRows = rows.filter((r) => r.oblastCases != null);
  const ukraineCasesRows = rows.filter((r) => r.ukraineCases != null);
  const tickRows = rows.filter((r) => r.tickCount != null);
  const infectedRows = rows.filter((r) => r.infectedTicksPct != null);
  const firstOblast = oblastCasesRows[0];
  const lastOblast = oblastCasesRows.at(-1);
  const firstUkraine = ukraineCasesRows[0];
  const lastUkraine = ukraineCasesRows.at(-1);
  const firstTicks = tickRows[0];
  const lastTicks = tickRows.at(-1);
  const firstInfected = infectedRows[0];
  const lastInfected = infectedRows.at(-1);
  const oblastCaseChange = changeBetween(firstOblast?.oblastCases, lastOblast?.oblastCases);
  const ukraineCaseChange = changeBetween(firstUkraine?.ukraineCases, lastUkraine?.ukraineCases);
  const tickChange = changeBetween(firstTicks?.tickCount, lastTicks?.tickCount);
  const infectedChange = firstInfected && lastInfected && firstInfected.infectedTicksPct != null && lastInfected.infectedTicksPct != null
    ? lastInfected.infectedTicksPct - firstInfected.infectedTicksPct : null;
  const rateGap = latest?.oblastRate != null && latest?.ukraineRate != null ? latest.oblastRate - latest.ukraineRate : null;
  const oblastToUkraineRate = latest?.oblastRate != null && latest.ukraineRate != null && latest.ukraineRate !== 0 ? latest.oblastRate / latest.ukraineRate : null;
  return <div className="space-y-4">
    <section className="chart-panel space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="panel-title mb-0">Річні показники та фільтр періоду</h2><Button size="sm" variant={selected.length ? "outline" : "default"} onClick={() => setSelected([])}>Усі роки</Button></div>
      <div className="flex flex-wrap gap-1.5">{years.map((year) => <Button key={year} size="sm" variant={selected.includes(year) ? "default" : "outline"} aria-pressed={selected.includes(year)} onClick={() => setSelected((old) => old.includes(year) ? old.filter((v) => v !== year) : [...old, year].sort((a,b)=>a-b))}>{year}</Button>)}</div>
    </section>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div className="chart-panel space-y-1"><p className="text-xs text-muted-foreground">Випадки в області · {latest?.year ?? "—"}</p><p className="text-2xl font-bold tabular-nums">{formatEpiNumber(latest?.oblastCases ?? null, 0)}</p><p className="text-xs text-muted-foreground">Абсолютна кількість</p></div>
      <div className="chart-panel space-y-1"><p className="text-xs text-muted-foreground">Захворюваність в області</p><p className="text-2xl font-bold tabular-nums">{formatEpiNumber(latest?.oblastRate ?? null)}</p><p className="text-xs text-muted-foreground">На 100 тис. населення</p></div>
      <div className="chart-panel space-y-1"><p className="text-xs text-muted-foreground">Чисельність кліщів · {latestTickCount?.year ?? "—"}</p><p className="text-2xl font-bold tabular-nums">{formatEpiNumber(latestTickCount?.tickCount ?? null, 0)}</p><p className="text-xs text-muted-foreground">Абсолютна кількість</p></div>
      <div className="chart-panel space-y-1"><p className="text-xs text-muted-foreground">Заражені кліщі · {latestInfectedShare?.year ?? "—"}</p><p className="text-2xl font-bold tabular-nums">{latestInfectedShare?.infectedTicksPct == null ? "—" : `${formatEpiNumber(latestInfectedShare.infectedTicksPct)}%`}</p><p className="text-xs text-muted-foreground">Частка, %</p></div>
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel exportId="incidence-absolute" title="Абсолютна кількість випадків: Україна та область">
        <div className="flex flex-wrap items-center justify-end gap-2"><label className="flex items-center gap-2 text-sm"><span className="text-muted-foreground">Період:</span><select aria-label="Період розрахунку прогнозу абсолютної кількості" className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-sm" value={absoluteForecastWindow} onChange={(event) => setAbsoluteForecastWindow(Number(event.target.value) as 5 | 15)}><option value={5}>5 років</option><option value={15}>15 років</option></select></label><Button size="sm" variant={showAbsoluteForecast ? "default" : "outline"} aria-pressed={showAbsoluteForecast} onClick={() => setShowAbsoluteForecast((value) => !value)}>{showAbsoluteForecast ? "Приховати прогноз" : "Показати прогноз"}</Button></div>
        {showAbsoluteForecast && !hasUkraineCasesForecast && !hasOblastCasesForecast && <p className="text-xs text-amber-700">Прогноз не сформовано: недостатньо річних значень для обох територій.</p>}
        <div className="h-80" id="incidence-absolute"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={absoluteChartData} margin={{ top: 22, right: 12, bottom: 8, left: 0 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3"/><XAxis dataKey="year" fontSize={11}/><YAxis allowDecimals={false} fontSize={11}/><Tooltip contentStyle={tooltipStyle} formatter={(v, name) => [formatEpiNumber(Number(v),0), String(name)]}/><Legend wrapperStyle={{fontSize:11}}/><Bar dataKey="ukraineCases" name="Україна · факт" fill="var(--chart-1)" maxBarSize={24}><LabelList dataKey="ukraineCases" position="top" formatter={(value) => value == null ? "" : formatEpiNumber(Number(value), 0)} fontSize={10} fill="var(--foreground)" /></Bar><Bar dataKey="oblastCases" name="Область · факт" fill="var(--chart-3)" maxBarSize={24}><LabelList dataKey="oblastCases" position="top" formatter={(value) => value == null ? "" : formatEpiNumber(Number(value), 0)} fontSize={10} fill="var(--foreground)" /></Bar>{showAbsoluteForecast && hasUkraineCasesForecast && <Bar dataKey="forecastBarUkraineCases" name="Україна · прогноз" fill="var(--chart-2)" maxBarSize={24} isAnimationActive={false}><LabelList dataKey="forecastBarUkraineCases" position="top" formatter={(value) => value == null ? "" : formatEpiNumber(Number(value), 0)} fontSize={10} fill="var(--foreground)" /></Bar>}{showAbsoluteForecast && hasOblastCasesForecast && <Bar dataKey="forecastBarOblastCases" name="Область · прогноз" fill="var(--chart-4)" maxBarSize={24} isAnimationActive={false}><LabelList dataKey="forecastBarOblastCases" position="top" formatter={(value) => value == null ? "" : formatEpiNumber(Number(value), 0)} fontSize={10} fill="var(--foreground)" /></Bar>}</ComposedChart></ResponsiveContainer></div>
      </Panel>
      <Panel exportId="incidence-rate" title="Інтенсивні показники захворюваності">
        <div className="flex flex-wrap items-center justify-end gap-2"><p className="text-xs text-muted-foreground">На 100 тис. населення</p><label className="flex items-center gap-2 text-sm"><span className="text-muted-foreground">Період:</span><select aria-label="Період розрахунку прогнозу інтенсивних показників" className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-sm" value={rateForecastWindow} onChange={(event) => setRateForecastWindow(Number(event.target.value) as 5 | 15)}><option value={5}>5 років</option><option value={15}>15 років</option></select></label><Button size="sm" variant={showRateForecast ? "default" : "outline"} aria-pressed={showRateForecast} onClick={() => setShowRateForecast((value) => !value)}>{showRateForecast ? "Приховати прогноз" : "Показати прогноз"}</Button></div>
        {showRateForecast && !hasUkraineRateForecast && !hasOblastRateForecast && <p className="text-xs text-amber-700">Недостатньо річних інтенсивних показників для розрахунку прогнозу (потрібні щонайменше 2 роки з числовими значеннями).</p>}
        <div className="h-80" id="incidence-rate"><ResponsiveContainer width="100%" height="100%"><LineChart data={rateChartData} margin={{ top: 22, right: 18, bottom: 8, left: 0 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3"/><XAxis dataKey="year" fontSize={11}/><YAxis fontSize={11} width={48}/><Tooltip contentStyle={tooltipStyle} formatter={(v, name) => [formatEpiNumber(Number(v)), String(name)]}/><Legend wrapperStyle={{fontSize:11}}/><Line dataKey="ukraineRateValue" name="Україна · факт" stroke="var(--chart-1)" strokeWidth={2} connectNulls={false} dot={{ r: 3 }}><LabelList dataKey="ukraineRateValue" position="top" formatter={(value) => value == null ? "" : formatEpiNumber(Number(value))} fontSize={10} fill="var(--foreground)" /></Line><Line dataKey="oblastRateValue" name="Область · факт" stroke="var(--chart-3)" strokeWidth={2} connectNulls={false} dot={{ r: 3 }}><LabelList dataKey="oblastRateValue" position="top" formatter={(value) => value == null ? "" : formatEpiNumber(Number(value))} fontSize={10} fill="var(--foreground)" /></Line>{showRateForecast && hasUkraineRateForecast && <Line type="linear" dataKey="forecastUkraineRate" name="Україна · прогноз" stroke="var(--chart-2)" strokeWidth={2.5} strokeDasharray="6 4" connectNulls dot={{r:5, strokeWidth:2}} activeDot={{r:7}} isAnimationActive={false}><LabelList dataKey="forecastUkraineRate" position="top" formatter={(value) => value == null ? "" : formatEpiNumber(Number(value))} fontSize={10} fill="var(--foreground)" /></Line>}{showRateForecast && hasOblastRateForecast && <Line type="linear" dataKey="forecastOblastRate" name="Область · прогноз" stroke="var(--chart-4)" strokeWidth={2.5} strokeDasharray="6 4" connectNulls dot={{r:5, strokeWidth:2}} activeDot={{r:7}} isAnimationActive={false}><LabelList dataKey="forecastOblastRate" position="top" formatter={(value) => value == null ? "" : formatEpiNumber(Number(value))} fontSize={10} fill="var(--foreground)" /></Line>}</LineChart></ResponsiveContainer></div>
      </Panel>
      <Panel exportId="incidence-tick-count" title="Чисельність кліщів на прапорокілометр за роками">
        <div className="h-72" id="incidence-tick-count"><ResponsiveContainer width="100%" height="100%"><BarChart data={trend} margin={{ top: 22, right: 12, bottom: 8, left: 0 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3"/><XAxis dataKey="year" fontSize={11}/><YAxis allowDecimals={false} fontSize={11}/><Tooltip contentStyle={tooltipStyle}/><Bar dataKey="tickCount" name="Чисельність кліщів" fill="var(--chart-2)" maxBarSize={38}><LabelList dataKey="tickCount" position="top" formatter={(value) => value == null ? "" : formatEpiNumber(Number(value), 0)} fontSize={10} fill="var(--foreground)" /></Bar></BarChart></ResponsiveContainer></div>
      </Panel>
      <Panel exportId="incidence-infected-ticks" title="Частка заражених кліщів">
        <div className="h-72" id="incidence-infected-ticks"><ResponsiveContainer width="100%" height="100%"><LineChart data={trend} margin={{ top: 22, right: 12, bottom: 8, left: 0 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3"/><XAxis dataKey="year" fontSize={11}/><YAxis unit="%" fontSize={11}/><Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${formatEpiNumber(Number(v))}%`, "Заражені кліщі"]}/><Line dataKey="infectedTicksPct" name="Заражені кліщі, %" stroke="var(--chart-4)" strokeWidth={2} connectNulls={false} dot={{ r: 3 }}><LabelList dataKey="infectedTicksPct" position="top" formatter={(value) => value == null ? "" : `${formatEpiNumber(Number(value))}%`} fontSize={10} fill="var(--foreground)" /></Line></LineChart></ResponsiveContainer></div>
      </Panel>
    </div>
    <Panel title="Ключові епідеміологічні спостереження">
      <div className="space-y-3 text-sm">
        <div><h3 className="font-semibold">Захворюваність населення</h3><ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>У Тернопільській області за доступний період {firstOblast?.year ?? "—"}–{lastOblast?.year ?? "—"} абсолютна кількість зареєстрованих випадків — {trendText(oblastCaseChange)}.</li>
          <li>Для України за доступний період {firstUkraine?.year ?? "—"}–{lastUkraine?.year ?? "—"} — {trendText(ukraineCaseChange)}.</li>
          {latest?.oblastCases != null && latest?.oblastRate != null && <li>Останній доступний рік ({latest.year}): в області зареєстровано {formatEpiNumber(latest.oblastCases, 0)} випадків; інтенсивний показник — {formatEpiNumber(latest.oblastRate)} на 100 тис. населення.</li>}
          {rateGap != null && <li>Різниця між обласним та загальнодержавним показниками захворюваності за {latest?.year}: {rateGap > 0 ? "вище" : rateGap < 0 ? "нижче" : "на рівні"} на {formatEpiNumber(Math.abs(rateGap))} на 100 тис. населення{oblastToUkraineRate == null ? "" : ` (${formatEpiNumber(oblastToUkraineRate)} раза від загальнодержавного рівня)`}.</li>}
        </ul></div>
        <div><h3 className="font-semibold">Ентомологічний моніторинг</h3><ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>Чисельність кліщів у доступних річних даних {firstTicks?.year ?? "—"}–{lastTicks?.year ?? "—"}: {trendText(tickChange)}.</li>
          <li>Частка заражених кліщів за той самий доступний інтервал: {infectedChange == null ? "недостатньо даних для порівняння" : `${infectedChange > 0 ? "зросла" : infectedChange < 0 ? "знизилася" : "не змінилася"} на ${formatEpiNumber(Math.abs(infectedChange))} відсоткового пункта`}.</li>
          <li>Показники чисельності та зараженості кліщів слід інтерпретувати з урахуванням обсягу відбору, території, сезону, біотопу та методики дослідження. Самі по собі вони не є оцінкою ризику інфікування населення.</li>
        </ul></div>
      </div>
    </Panel>
    <Panel title="Хвороба Лайма: коротка характеристика">
      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <div><h3 className="font-semibold">Збудник і передавання</h3><p className="text-muted-foreground">Хвороба Лайма (Лайм-бореліоз) — природно-вогнищева трансмісивна інфекція, спричинена бактеріями комплексу Borrelia burgdorferi sensu lato. Передавання людині відбувається переважно через укус зараженого іксодового кліща.</p></div>
        <div><h3 className="font-semibold">Клінічні прояви</h3><p className="text-muted-foreground">Можливі ранні локалізовані прояви, зокрема мігруюча еритема, а також дисеміновані та пізні прояви з ураженням нервової системи, серця, суглобів та інших органів.</p></div>
        <div><h3 className="font-semibold">Лабораторна діагностика</h3><p className="text-muted-foreground">Діагностичну тактику визначають клінічні прояви та епідеміологічний анамнез. Серологічні результати оцінюють з урахуванням стадії хвороби; ранній негативний результат не завжди виключає інфекцію. При типовій мігруючій еритемі діагноз може встановлюватися клінічно.</p></div>
        <div><h3 className="font-semibold">Профілактика</h3><p className="text-muted-foreground">Рекомендовано використовувати закритий одяг і репеленти, проводити само- та взаємоогляд після відвідування природних територій, а кліща видаляти якомога швидше належним способом. Профілактичне дослідження знятого кліща не замінює медичної оцінки після укусу.</p></div>
      </div>
    </Panel>
    <TopicGuidance section="incidence" />
  </div>;
}
