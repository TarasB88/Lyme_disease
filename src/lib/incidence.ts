export type IncidenceYear = {
  year: number;
  ukrainePopulationThousands: number | null;
  oblastPopulation: number | null;
  ukraineCases: number | null;
  ukraineRate: number | null;
  ukraineChangePct: number | null;
  oblastCases: number | null;
  oblastRate: number | null;
  oblastChangePct: number | null;
  tickCount: number | null;
  tickCountChangePct: number | null;
  infectedTicksPct: number | null;
  infectedTicksChangePct: number | null;
};

function cellNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string" || !value.trim()) return null;
  const cleaned = value.replace(/[\u00a0\u202f]/g, " ").trim().replace(/\s+/g, "").replace(/%$/, "").replace(",", ".");
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function cellYear(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^(\d{4})(?:\s*(?:р\.?|року))?$/i);
  return match ? Number(match[1]) : null;
}

/** Linear trend from the selected number of latest annual observations. */
export function forecastAnnualIndicator(
  rows: IncidenceYear[],
  field: "ukraineCases" | "oblastCases" | "ukraineRate" | "oblastRate",
  targetYear: number,
  windowYears: 5 | 15 = 5,
): number | null {
  const minimumObservations = windowYears === 15 ? 5 : 3;
  const points = rows
    .filter((row) => row[field] != null && Number.isFinite(row[field]))
    .sort((a, b) => a.year - b.year)
    .slice(-windowYears)
    .map((row) => ({ year: row.year, value: row[field] as number }));
  if (points.length < minimumObservations) return null;

  const meanYear = points.reduce((sum, point) => sum + point.year, 0) / points.length;
  const meanValue = points.reduce((sum, point) => sum + point.value, 0) / points.length;
  const denominator = points.reduce((sum, point) => sum + (point.year - meanYear) ** 2, 0);
  if (!denominator) return null;
  const slope = points.reduce((sum, point) => sum + (point.year - meanYear) * (point.value - meanValue), 0) / denominator;
  const estimate = Math.max(0, meanValue + slope * (targetYear - meanYear));
  return field === "ukraineCases" || field === "oblastCases" ? Math.round(estimate) : estimate;
}

export function annualObservationCount(
  rows: IncidenceYear[],
  field: "ukraineCases" | "oblastCases" | "ukraineRate" | "oblastRate",
): number {
  return rows.filter((row) => row[field] != null && Number.isFinite(row[field])).length;
}

/** Annual cross-tab: A:B population, C year, D:F Ukraine, G:I oblast, J:K ticks examined, L:M infected share. */
export function parseIncidenceSheet(grid: unknown[][]): IncidenceYear[] {
  const byYear = new Map<number, IncidenceYear>();
  for (const row of grid) {
    const year = cellYear(row[2]);
    if (year == null || year < 1900 || year > 2200) continue;
    const value = (index: number) => cellNumber(row[index]);
    const fields = [0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(value);
    // Keep planned future-year rows out until at least one source field is populated.
    if (fields.every((field) => field == null)) continue;
    const parsed: IncidenceYear = {
      year,
      ukrainePopulationThousands: value(0),
      oblastPopulation: value(1),
      ukraineCases: value(3),
      ukraineRate: value(4),
      ukraineChangePct: value(5),
      oblastCases: value(6),
      oblastRate: value(7),
      oblastChangePct: value(8),
      tickCount: value(9),
      tickCountChangePct: value(10),
      infectedTicksPct: value(11),
      infectedTicksChangePct: value(12),
    };
    const existing = byYear.get(year);
    if (!existing) {
      byYear.set(year, parsed);
      continue;
    }
    // Merge duplicate year rows instead of dropping later populated indicators.
    for (const key of Object.keys(parsed) as (keyof IncidenceYear)[]) {
      if (key !== "year" && existing[key] == null && parsed[key] != null) {
        Object.assign(existing, { [key]: parsed[key] });
      }
    }
  }
  return [...byYear.values()].sort((a, b) => a.year - b.year);
}

export const incidenceYears = (rows: IncidenceYear[]) => rows.map((row) => row.year);
export const formatEpiNumber = (value: number | null, digits = 2) =>
  value == null ? "—" : value.toLocaleString("uk-UA", { maximumFractionDigits: digits });
