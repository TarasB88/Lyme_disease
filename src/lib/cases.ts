export type CaseRecord = {
  date: string | null;
  age: number | null;
  diagnosis: string;
  district: string | null;
  community: string | null;
  labResult: string | null;
  residenceType?: "urban" | "rural" | null;
  reportYear?: number | null;
  classificationGroup?: "Відхилений" | "Підтверджений" | "Ймовірний" | "Можливий" | "Не визначено";
  isValidCase?: boolean;
  registrationRegion?: string;
  status?: string;
  settlement?: string | null;
  lat?: number | null;
  lng?: number | null;
  geoMatched?: boolean;
};

export const AGE_GROUPS = [
  { id: "0-17", label: "0–17", min: 0, max: 17 },
  { id: "18-39", label: "18–39", min: 18, max: 39 },
  { id: "40-59", label: "40–59", min: 40, max: 59 },
  { id: "60+", label: "60+", min: 60, max: 200 },
] as const;

export type Filters = {
  years: string[]; // "yyyy"; empty = all years
  months: string[]; // "01".."12"; empty = all months
  district: string;
  community: string;
  age: string;
};

export const ALL = "all";

/** Derive only a category on the server; never return settlement names. */
export function residenceType(value: unknown): "urban" | "rural" | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  if (/^(м\.|місто|смт\.?)\s/i.test(name)) return "urban";
  if (/^(с\.|село)\s/i.test(name)) return "rural";
  return null;
}

export function residenceCounts(rows: CaseRecord[]) {
  return [
    { name: "Міське населення", total: rows.filter((r) => r.residenceType === "urban").length },
    { name: "Сільське населення", total: rows.filter((r) => r.residenceType === "rural").length },
    { name: "Не визначено", total: rows.filter((r) => !r.residenceType).length },
  ];
}

export function applyFilters(rows: CaseRecord[], f: Filters): CaseRecord[] {
  const g = AGE_GROUPS.find((a) => a.id === f.age);
  return rows.filter((r) => {
    if (f.years.length && !f.years.includes(String(r.reportYear ?? r.date?.slice(0, 4) ?? ""))) return false;
    if (f.months.length && (!r.date || !f.months.includes(r.date.slice(5, 7)))) return false;
    if (f.district !== ALL && r.district !== f.district) return false;
    if (f.community !== ALL && r.community !== f.community) return false;
    if (g && (r.age == null || r.age < g.min || r.age > g.max)) return false;
    return true;
  });
}

export function monthlySeries(rows: CaseRecord[]) {
  const map = new Map<string, { month: string; total: number }>();
  for (const r of rows) {
    const m = r.date?.slice(0, 7);
    if (!m) continue;
    const e = map.get(m) ?? { month: m, total: 0 };
    e.total++;
    map.set(m, e);
  }
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
}

export function communityTable(rows: CaseRecord[]) {
  const map = new Map<string, { community: string; district: string; total: number; ages: number[] }>();
  for (const r of rows) {
    const key = r.community ?? "Не вказано";
    const e = map.get(key) ?? { community: key, district: r.district ?? "—", total: 0, ages: [] };
    e.total++;
    if (r.age != null) e.ages.push(r.age);
    map.set(key, e);
  }
  return [...map.values()]
    .map(({ ages, ...e }) => ({ ...e, medianAge: median(ages) }))
    .sort((a, b) => b.total - a.total);
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function uniq(values: (string | null)[]) {
  return [...new Set(values.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, "uk"));
}

/** "Бережанська ОТГ" / "Бережанська міська громада" → "Бережанська" (join key between sheet and map). */
export const communityKey = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export function countsByCommunity(rows: CaseRecord[]) {
  const m = new Map<string, number>();
  for (const r of rows) if (r.community) m.set(communityKey(r.community), (m.get(communityKey(r.community)) ?? 0) + 1);
  return m;
}

/** Class 0 = no cases; 1..5 = square-root scale over max, so a few large hubs do not wash out the rest. */
export function choroClass(n: number, max: number) {
  if (n <= 0 || max <= 0) return 0;
  return Math.min(5, Math.max(1, Math.ceil(Math.sqrt(n / max) * 5)));
}

/** Default year: current calendar year if the data has it, otherwise the latest available. */
export function defaultYear(years: string[], now = new Date()) {
  const cur = String(now.getFullYear());
  return years.includes(cur) ? cur : years[years.length - 1];
}
