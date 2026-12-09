export type TickBiteMonth = { year: number; month: string; monthIndex: number; count: number };
export type TickBiteYear = { year: number; total: number };
export type TickActivity = { year: number; firstAttackDate: string | null; lastAttackDate: string | null; seasonDays: number | null };
export type TickData = { bites: TickBiteMonth[]; biteYears: TickBiteYear[]; activity: TickActivity[] };

const MONTHS = ["січень", "лютий", "березень", "квітень", "травень", "червень", "липень", "серпень", "вересень", "жовтень", "листопад", "грудень"];

function dateLabel(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${String(value.getUTCDate()).padStart(2, "0")}.${String(value.getUTCMonth() + 1).padStart(2, "0")}.`;
  }
  if (typeof value === "string" && value.trim()) return value.trim();
  return null;
}

// Google Sheets CSV exports can represent calculated/formatted numeric cells as text
// (for example "231", "231,0" or "231 днів"). Accept those without parsing dates.
function numericCell(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const normalized = value.replace(/[\u00a0\u202f]/g, " ").trim().replace(/\s+/g, "");
  const match = normalized.match(/^([+-]?\d+(?:[.,]\d+)?)(?:днів?|доби?|дн\.?)?$/i);
  if (!match) return null;
  const parsed = Number(match[1].replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

/** Parse the two source worksheets without filling blank years or altering source values. */
export function parseTickWorkbook(bitesGrid: unknown[][], activityGrid: unknown[][]): TickData {
  const biteHeader = bitesGrid[0] ?? [];
  const totalRow = bitesGrid.find((row) => /^всього\s*:?$/i.test(String(row[1] ?? "").trim().toLocaleLowerCase("uk")));
  const bites: TickBiteMonth[] = [];
  const biteYears: TickBiteYear[] = [];

  for (let col = 2; col < biteHeader.length; col += 1) {
    const year = Number(biteHeader[col]);
    if (!Number.isInteger(year) || year < 1900 || year > 2200) continue;
    const yearRows: TickBiteMonth[] = [];
    for (const row of bitesGrid.slice(1)) {
      const month = String(row[1] ?? "").trim().toLocaleLowerCase("uk");
      const monthIndex = MONTHS.indexOf(month);
      if (monthIndex < 0) continue;
      const raw = row[col];
      const count = numericCell(raw);
      if (count == null) continue;
      yearRows.push({ year, month: MONTHS[monthIndex], monthIndex, count });
    }
    // A column containing only blank cells is not a reported year, even if its total cell is zero.
    if (!yearRows.length) continue;
    bites.push(...yearRows);
    const totalValue = totalRow?.[col];
    biteYears.push({
      year,
      total: numericCell(totalValue) ?? yearRows.reduce((sum, row) => sum + row.count, 0),
    });
  }

  const activity: TickActivity[] = [];
  const activityHeader = activityGrid[0] ?? [];
  const headerText = activityHeader.map((cell) => String(cell ?? "").trim().toLocaleLowerCase("uk"));
  const yearCol = Math.max(0, headerText.findIndex((cell) => /^(рік|роки|year)$/.test(cell)));
  const firstDateCol = Math.max(0, headerText.findIndex((cell) => /перш|початок|first/.test(cell)));
  const lastDateCol = Math.max(0, headerText.findIndex((cell) => /остан|заверш|кінець|last/.test(cell)));
  const durationHeaderCol = headerText.findIndex((cell) => /тривал|днів|день|duration/.test(cell));
  const durationCol = durationHeaderCol >= 0 ? durationHeaderCol : 3;

  for (const row of activityGrid.slice(1)) {
    const year = Number(row[yearCol]);
    if (!Number.isInteger(year) || year < 1900 || year > 2200) continue;
    const firstAttackDate = dateLabel(row[firstDateCol || 1]);
    const lastAttackDate = dateLabel(row[lastDateCol >= 0 ? lastDateCol : 2]);
    const seasonDays = numericCell(row[durationCol]);
    if (firstAttackDate || lastAttackDate || seasonDays != null) {
      activity.push({ year, firstAttackDate, lastAttackDate, seasonDays });
    }
  }
  return { bites, biteYears, activity };
}

export const tickBiteYears = (data: TickData) => data.biteYears.map((r) => r.year).sort((a, b) => a - b);
