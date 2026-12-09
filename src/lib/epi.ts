import { AGE_GROUPS, applyFilters, type CaseRecord, type Filters } from "./cases";

const pad = (n: number) => String(n).padStart(2, "0");
const addMonths = (ym: string, k: number) => {
  const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + k, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

/**
 * Seasonal forecast: for each future month the expected count is the mean of that
 * calendar month over previous complete years; 95% interval uses Poisson + between-year
 * variance (var = mean + sd²). Needs at least 2 prior years for the month.
 */
export function seasonalForecast(rows: CaseRecord[], lastMonth: string, horizon = 6) {
  const counts = new Map<string, number>();
  for (const r of rows) { const m = r.date?.slice(0, 7); if (m) counts.set(m, (counts.get(m) ?? 0) + 1); }
  const firstYear = Math.min(...[...counts.keys()].map((m) => Number(m.slice(0, 4))));
  const out: { month: string; forecast: number; lo: number; hi: number }[] = [];
  for (let k = 1; k <= horizon; k++) {
    const ym = addMonths(lastMonth, k);
    const y = Number(ym.slice(0, 4)), mm = ym.slice(5, 7);
    const hist: number[] = [];
    for (let yy = firstYear; yy < y; yy++) if (`${yy}-${mm}` <= lastMonth) hist.push(counts.get(`${yy}-${mm}`) ?? 0);
    if (hist.length < 2) continue;
    const mean = hist.reduce((a, b) => a + b, 0) / hist.length;
    const sd2 = hist.reduce((a, b) => a + (b - mean) ** 2, 0) / (hist.length - 1);
    const se = Math.sqrt(mean + sd2);
    out.push({ month: ym, forecast: +mean.toFixed(1), lo: +Math.max(0, mean - 1.96 * se).toFixed(1), hi: +(mean + 1.96 * se).toFixed(1) });
  }
  return out;
}

export function seasonPhase(month: number) {
  if (month >= 4 && month <= 7) return "Пік сезонної активності кліщів Ixodes ricinus (квітень–липень): очікується найбільше звернень.";
  if (month >= 8 && month <= 10) return "Осінній підйом активності кліщів (серпень–жовтень): зберігається ризик присмоктувань.";
  if (month === 3 || month === 11) return "Перехідний період: активність кліщів можлива за температури понад +5 °C.";
  return "Міжсезоння: активність кліщів мінімальна, нові випадки здебільшого пов'язані з пізньою діагностикою.";
}

export function epiBrief(rows: CaseRecord[], prevRows: CaseRecord[] | null, now = new Date()) {
  const n = rows.length;
  const lines: string[] = [seasonPhase(now.getMonth() + 1)];
  if (!n) return [...lines, "За обраними фільтрами випадків не зареєстровано."];
  lines.push(`Обліковано ${n} випадків з остаточним діагнозом «Хвороба Лайма». Період визначається датою остаточного діагнозу.`);
  if (prevRows && prevRows.length) {
    const d = ((n - prevRows.length) / prevRows.length) * 100;
    lines.push(`Порівняно з аналогічним періодом попереднього року: ${d >= 0 ? "зростання" : "зниження"} на ${Math.abs(d).toFixed(0)}% (${prevRows.length} → ${n}).`);
  }
  const byC = new Map<string, number>();
  for (const r of rows) if (r.community) byC.set(r.community, (byC.get(r.community) ?? 0) + 1);
  const top = [...byC.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (top.length) {
    const s = top.reduce((a, [, v]) => a + v, 0);
    lines.push(`Територіальна концентрація: ${top.map(([c, v]) => `${c} (${v})`).join(", ")} — разом ${((s / n) * 100).toFixed(0)}% випадків.`);
  }
  const ages = AGE_GROUPS.map((g) => ({ g, c: rows.filter((r) => r.age != null && r.age >= g.min && r.age <= g.max).length })).sort((a, b) => b.c - a.c);
  if (ages[0]?.c) lines.push(`Найбільше випадків у віковій групі ${ages[0].g.label} років (${((ages[0].c / n) * 100).toFixed(0)}% усіх випадків). Без чисельності населення це не оцінка вікового ризику.`);
  const urban = rows.filter((r) => r.residenceType === "urban").length, rural = rows.filter((r) => r.residenceType === "rural").length;
  if (urban + rural) lines.push(`Мешканці міст — ${((urban / (urban + rural)) * 100).toFixed(0)}%, сіл — ${((rural / (urban + rural)) * 100).toFixed(0)}% (серед випадків з відомим типом місцевості).`);
  return lines;
}



export type EpiMetric = {
  year: number;
  previousYear: number;
  currentPeriod: number;
  previousPeriod: number;
  yearChange: number | null;
  month: string | null;
  previousMonth: string | null;
  monthCount: number;
  previousMonthCount: number;
  previousMonthObserved: boolean;
  monthChange: number | null;
  monthlySlope: number | null;
  monthlyTrend: "up" | "down" | "stable" | "insufficient";
  annualSlope: number | null;
  annualTrend: "up" | "down" | "stable" | "insufficient";
  seasonalCorrelation: number | null;
  correlationN: number;
  total: number;
  ageMedian: number | null;
  ageKnown: number;
  ageMissing: number;
  ageGroups: { label: string; count: number; share: number }[];
  residence: { label: string; count: number; share: number }[];
  labResults: { label: string; count: number; share: number }[];
  topCommunities: { name: string; count: number; share: number }[];
  periodLabel: string;
};

const monthKey = (date: string | null) => date?.slice(0, 7) ?? null;
const monthCountMap = (rows: CaseRecord[]) => {
  const map = new Map<string, number>();
  for (const row of rows) {
    const key = monthKey(row.date);
    if (key) map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
};
const pearson = (a: number[], b: number[]) => {
  if (a.length < 3 || a.length !== b.length) return null;
  const ma = a.reduce((s, x) => s + x, 0) / a.length;
  const mb = b.reduce((s, x) => s + x, 0) / b.length;
  const numerator = a.reduce((s, x, i) => s + (x - ma) * (b[i]! - mb), 0);
  const da = Math.sqrt(a.reduce((s, x) => s + (x - ma) ** 2, 0));
  const db = Math.sqrt(b.reduce((s, x) => s + (x - mb) ** 2, 0));
  return da && db ? numerator / (da * db) : null;
};
const regressionSlope = (values: number[], xValues = values.map((_, i) => i)) => {
  if (values.length < 3 || xValues.length !== values.length) return null;
  const xMean = xValues.reduce((s, x) => s + x, 0) / xValues.length;
  const yMean = values.reduce((s, x) => s + x, 0) / values.length;
  const denominator = xValues.reduce((s, x) => s + (x - xMean) ** 2, 0);
  return denominator ? values.reduce((s, y, i) => s + (xValues[i]! - xMean) * (y - yMean), 0) / denominator : null;
};
const trendDirection = (slope: number | null, mean: number) => {
  if (slope == null) return "insufficient" as const;
  const relative = mean > 0 ? Math.abs(slope) / mean : Math.abs(slope);
  if (relative < 0.03) return "stable" as const;
  return slope > 0 ? "up" as const : "down" as const;
};
const medianValue = (values: number[]) => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b), mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

/**
 * Descriptive epidemiological analysis. All comparisons use the same geographic/age
 * filters; YoY keeps the selected calendar months. Counts are not incidence rates.
 */
export function epidemiologicalMetrics(data: CaseRecord[], selectedRows: CaseRecord[], filters: Filters): EpiMetric {
  const scoped = applyFilters(data, { ...filters, years: [], months: [] });
  const availableYears = scoped.flatMap((r) => r.date ? [Number(r.date.slice(0, 4))] : []);
  const selectedYear = filters.years.length ? Math.max(...filters.years.map(Number)) : Math.max(0, ...availableYears);
  const previousYear = selectedYear - 1;
  const latestDataYear = Math.max(0, ...availableYears);
  const latestSelectedYearMonth = scoped
    .filter((r) => r.date?.startsWith(String(selectedYear)))
    .reduce((max, r) => Math.max(max, Number(r.date!.slice(5, 7))), 0);
  // For the current/incomplete year, compare only elapsed months; for past years use the full year.
  const comparisonMonths = filters.months.length
    ? filters.months
    : selectedYear === latestDataYear
      ? Array.from({ length: latestSelectedYearMonth }, (_, i) => pad(i + 1))
      : [];
  const compare = (year: number) => applyFilters(data, { ...filters, years: [String(year)], months: comparisonMonths });
  const previousRows = selectedYear ? compare(previousYear) : [];
  const currentRows = selectedYear ? compare(selectedYear) : selectedRows;
  const currentPeriod = currentRows.length;
  const previousPeriod = previousRows.length;
  const yearChange = previousPeriod > 0 ? ((currentPeriod - previousPeriod) / previousPeriod) * 100 : null;

  // Month-to-month reporting follows the selected (latest, if multiple) year.
  // Geographic and age filters remain in force; the month filter is intentionally
  // omitted so the adjacent calendar month can still be compared.
  const selectedYearRows = scoped.filter((r) => r.date?.startsWith(String(selectedYear)));
  const monthlyMap = monthCountMap(selectedYearRows);
  const observedMonths = [...monthlyMap.keys()].sort();
  const month = observedMonths.at(-1) ?? null;
  const previousMonth = month ? addMonths(month, -1) : null;
  const monthCount = month ? monthlyMap.get(month) ?? 0 : 0;
  const previousMonthObserved = previousMonth ? monthlyMap.has(previousMonth) : false;
  const previousMonthCount = previousMonth ? monthlyMap.get(previousMonth) ?? 0 : 0;
  const monthChange = previousMonth && previousMonthObserved && previousMonthCount > 0 ? ((monthCount - previousMonthCount) / previousMonthCount) * 100 : null;

  // The 12-month trend uses the full filtered history, anchored to the
  // selected year's latest observed month (not just rows from that year).
  const trendMonthMap = monthCountMap(scoped);
  const last12 = month ? Array.from({ length: 12 }, (_, i) => addMonths(month, i - 11)).map((m) => trendMonthMap.get(m) ?? 0) : [];
  const monthlySlope = regressionSlope(last12);
  const monthlyMean = last12.length ? last12.reduce((s, n) => s + n, 0) / last12.length : 0;
  const monthlyTrend = trendDirection(monthlySlope, monthlyMean);

  const annualMap = new Map<number, number>();
  for (const [m, n] of monthlyMap) {
    const y = Number(m.slice(0, 4));
    annualMap.set(y, (annualMap.get(y) ?? 0) + n);
  }
  // Exclude the latest data year when it may be incomplete. If the user
  // selected a historical year, calculate the long-term trend only up to it.
  const annualCutoff = selectedYear > 0 ? selectedYear : latestDataYear;
  const annualYears = [...annualMap.keys()]
    .filter((y) => y < latestDataYear && y <= annualCutoff)
    .sort((a, b) => a - b)
    .slice(-5);
  const annualValues = annualYears.map((y) => annualMap.get(y) ?? 0);
  const annualSlope = regressionSlope(annualValues, annualYears);
  const annualMean = annualValues.length ? annualValues.reduce((s, n) => s + n, 0) / annualValues.length : 0;
  const annualTrend = trendDirection(annualSlope, annualMean);

  const currentYearMap = monthCountMap(scoped.filter((r) => r.date?.startsWith(String(selectedYear))));
  const previousYearMap = monthCountMap(scoped.filter((r) => r.date?.startsWith(String(previousYear))));
  // Correlation is withheld for the latest (potentially incomplete) calendar year.
  const seasonalCorrelation = selectedYear > 0 && selectedYear < latestDataYear ? pearson(
    Array.from({ length: 12 }, (_, i) => currentYearMap.get(`${selectedYear}-${pad(i + 1)}`) ?? 0),
    Array.from({ length: 12 }, (_, i) => previousYearMap.get(`${previousYear}-${pad(i + 1)}`) ?? 0),
  ) : null;

  const ageKnown = selectedRows.filter((r) => r.age != null).length;
  const ageGroups = AGE_GROUPS.map((g) => {
    const count = selectedRows.filter((r) => r.age != null && r.age >= g.min && r.age <= g.max).length;
    return { label: g.label, count, share: ageKnown ? count / ageKnown * 100 : 0 };
  });
  const communities = new Map<string, number>();
  for (const row of selectedRows) if (row.community) communities.set(row.community, (communities.get(row.community) ?? 0) + 1);
  const topCommunities = [...communities].sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([name, count]) => ({ name, count, share: selectedRows.length ? count / selectedRows.length * 100 : 0 }));
  const residence = [
    { label: "Міське", count: selectedRows.filter((r) => r.residenceType === "urban").length },
    { label: "Сільське", count: selectedRows.filter((r) => r.residenceType === "rural").length },
    { label: "Не визначено", count: selectedRows.filter((r) => !r.residenceType).length },
  ].map((r) => ({ ...r, share: selectedRows.length ? r.count / selectedRows.length * 100 : 0 }));
  const labMap = new Map<string, number>();
  for (const row of selectedRows) if (row.labResult) labMap.set(row.labResult, (labMap.get(row.labResult) ?? 0) + 1);
  const labResults = [...labMap].sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([label, count]) => ({ label, count, share: labMap.size ? count / [...labMap.values()].reduce((sum, n) => sum + n, 0) * 100 : 0 }));
  const monthsLabel = comparisonMonths.length
    ? `${comparisonMonths[0]}–${comparisonMonths[comparisonMonths.length - 1]}`
    : "усі 12 місяців";
  return {
    year: selectedYear, previousYear, currentPeriod, previousPeriod, yearChange,
    month, previousMonth, monthCount, previousMonthCount, previousMonthObserved, monthChange,
    monthlySlope, monthlyTrend, annualSlope, annualTrend, seasonalCorrelation,
    correlationN: seasonalCorrelation == null ? 0 : 12, total: selectedRows.length,
    ageMedian: medianValue(selectedRows.flatMap((r) => r.age == null ? [] : [r.age])),
    ageKnown,
    ageMissing: selectedRows.filter((r) => r.age == null).length,
    ageGroups, residence, labResults, topCommunities,
    periodLabel: `${selectedYear || "невідомий рік"} · ${monthsLabel}`,
  };
}
