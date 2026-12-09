export type Indicator = { group: string; name: string; year: number; count: number; reportedValue: number | null; unit: string };

function cellText(value: unknown): string {
  return value == null ? "" : String(value).replace(/[\u00a0\u202f]/g, " ").trim().replace(/\s+/g, " ");
}

/** Google Sheets exports can return numeric-looking cells as localized text. */
function numericCell(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;

  let raw = value.replace(/[\u00a0\u202f\s]/g, "").replace(/%$/, "").trim();
  if (!raw || /^(?:—|-|н\/д|n\/a)$/i.test(raw)) return null;

  if (raw.includes(",") && raw.includes(".")) {
    raw = raw.lastIndexOf(",") > raw.lastIndexOf(".")
      ? raw.replace(/\./g, "").replace(",", ".")
      : raw.replace(/,/g, "");
  } else {
    raw = raw.replace(",", ".");
  }

  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function yearCell(value: unknown): number | null {
  const numeric = numericCell(value);
  if (numeric != null && Number.isInteger(numeric) && numeric >= 1900 && numeric <= 2100) return numeric;
  const match = cellText(value).match(/(?:^|\D)((?:19|20)\d{2})(?:\D|$)/);
  return match ? Number(match[1]) : null;
}

function findYearHeader(grid: unknown[][]): { rowIndex: number; columns: { col: number; year: number }[] } {
  let best = { rowIndex: 0, columns: [] as { col: number; year: number }[] };
  // The source sometimes gains a title/subheader row when new reporting periods are added.
  for (let rowIndex = 0; rowIndex < Math.min(grid.length, 6); rowIndex++) {
    const row = grid[rowIndex] ?? [];
    const seen = new Set<number>();
    const columns: { col: number; year: number }[] = [];
    for (let col = 2; col < row.length; col++) {
      const year = yearCell(row[col]);
      if (year == null || seen.has(year)) continue;
      seen.add(year);
      columns.push({ col, year });
    }
    if (columns.length > best.columns.length) best = { rowIndex, columns };
  }
  return best;
}

/** The source is an annual cross-tab, not individual examination records. */
export function parseIndicators(grid: unknown[][]): Indicator[] {
  const { rowIndex: headerIndex, columns: yearColumns } = findYearHeader(grid);
  if (!yearColumns.length) return [];

  const output: Indicator[] = [];
  let group = "Загальні показники";
  let unit = "на 100 тис.";

  for (const row of grid.slice(headerIndex + 2)) {
    const name = cellText(row[1]);
    if (!name) continue;

    const marker = cellText(row[2]).toLocaleLowerCase("uk").replace(/[.:]$/, "");
    if (marker === "абс") {
      group = name.replace(/:$/, "");
      unit = cellText(row[3]) === "%" ? "%" : "на 100 тис.";
      continue;
    }

    // Numbered data rows are independent measures, not children of the preceding section.
    if (row[0] != null && cellText(row[0]) !== "") {
      group = name;
      unit = name.startsWith("Кількість хворих") ? "на 100 тис." : "%";
    }

    for (const { col, year } of yearColumns) {
      const count = numericCell(row[col]);
      const reportedValue = numericCell(row[col + 1]);
      if (count == null) continue;

      output.push({
        group,
        name: name.replace(/^-\s*/, "").replace(/[, :]$/, ""),
        year,
        count,
        reportedValue,
        unit: name.startsWith("Кількість хворих") ? "на 100 тис." : unit,
      });
    }
  }
  return output;
}

export const indicatorYears = (data: Indicator[]) => [...new Set(data.map((r) => r.year))].sort((a, b) => a - b);
export const filterIndicatorYears = (data: Indicator[], years: number[]) => data.filter((r) => years.length === 0 || years.includes(r.year));

export type IndicatorBasis = { denominator: number | null; label: string; validated: boolean; remainder: number };

/** Verify each percentage against its own annual basis; never pool denominators or infer population from a rate. */
export function indicatorBasis(data: Indicator[], group: string, year: number): IndicatorBasis {
  const rows = data.filter((r) => r.group === group && r.year === year);
  const missing = { denominator: null, label: "Знаменник не підтверджено джерелом", validated: false, remainder: 0 };
  if (!rows.length || rows.some((r) => r.unit !== "%" || r.reportedValue == null)) return missing;
  const annual = data.filter((r) => r.year === year);
  const total = annual.find((r) => r.name.startsWith("Кількість хворих та підозрілих"));
  const confirmed = annual.find((r) => r.name === "Підтверджені випадки Хвороби Лайма");
  const candidates = [
    { denominator: confirmed?.count ?? 0, label: "Підтверджені випадки" },
    { denominator: total?.count ?? 0, label: "Хворі та підозрілі за екстреними повідомленнями" },
    ...(rows.length > 1 ? [{ denominator: rows.reduce((n, r) => n + r.count, 0), label: "Сума категорій цієї групи (узгоджено з відсотками джерела)" }] : []),
  ];
  const sum = rows.reduce((n, r) => n + r.count, 0);
  const match = candidates.find((c) => c.denominator > 0 && sum <= c.denominator && rows.every((r) => r.reportedValue != null && r.reportedValue >= 0 && r.reportedValue <= 100 && Math.abs(r.count / c.denominator * 100 - r.reportedValue) <= 0.11));
  return match ? { ...match, validated: true, remainder: match.denominator - sum } : missing;
}
