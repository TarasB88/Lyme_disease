import type { CaseRecord } from "./cases";

export type CaseMode = "valid" | "all" | "possible" | "rejected";
export type GeoPoint = { lat: number; lng: number; community: string | null; district: string | null };
export type EnrichedCase = CaseRecord & {
  reportYear: number | null;
  classificationGroup: "Відхилений" | "Підтверджений" | "Ймовірний" | "Можливий" | "Не визначено";
  isValidCase: boolean;
  registrationRegion: string;
  status: string;
  settlement: string | null;
  lat: number | null;
  lng: number | null;
  geoMatched: boolean;
};

const clean = (v: unknown) => v == null ? "" : String(v).trim();
const normHeader = (v: unknown) => clean(v).toLocaleLowerCase("uk")
  .normalize("NFD").replace(/\p{Diacritic}/gu, "")
  .replace(/[’'"`]/g, "").replace(/[^a-zа-яіїєґ0-9]+/gu, " ").trim();
export function normalizePlaceName(value: unknown): string {
  return clean(value).toLocaleLowerCase("uk")
    .replace(/[’'"`]/g, "")
    .replace(/\s+/g, " ")
    .replace(/^(с\s*\.|село\s+)/u, "с.")
    .replace(/^(м\s*\.|місто\s+)/u, "м.")
    .replace(/^(с-ще|смт\.?|селище)\s*/u, "смт ")
    .replace(/^(х\s*\.|хутір\s+)/u, "х.")
    .replace(/^(ур\s*\.|урочище\s+)/u, "ур.")
    .replace(/^(с\.|м\.|х\.|ур\.)\s*/u, "$1 ")
    .replace(/\s+/g, " ").trim();
}
function parseDate(v: unknown): Date | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v;
  if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
  const s = clean(v);
  if (!s) return null;
  const dmy = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/);
  if (dmy) {
    const d = new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])));
    return d.getUTCFullYear() === Number(dmy[3]) && d.getUTCMonth() === Number(dmy[2]) - 1 && d.getUTCDate() === Number(dmy[1]) ? d : null;
  }
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (iso) {
    const d = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
    return d.getUTCFullYear() === Number(iso[1]) && d.getUTCMonth() === Number(iso[2]) - 1 && d.getUTCDate() === Number(iso[3]) ? d : null;
  }
  return null;
}
const yearOf = (v: unknown) => parseDate(v)?.getUTCFullYear() ?? null;
const classify = (status: string, classification: string): EnrichedCase["classificationGroup"] => {
  if (status === "Відхилений" || classification === "Відхилений випадок") return "Відхилений";
  if (["Підтверджений випадок", "Лабораторно-підтверджений"].includes(classification)) return "Підтверджений";
  if (["Ймовірний випадок", "Клінічно сумісний"].includes(classification)) return "Ймовірний";
  if (classification === "Можливий випадок") return "Можливий";
  return "Не визначено";
};
const validCoord = (lat: unknown, lng: unknown): { lat: number; lng: number } | null => {
  const y = Number(lat), x = Number(lng);
  return Number.isFinite(y) && Number.isFinite(x) && y >= 48 && y <= 51 && x >= 24 && x <= 27 ? { lat: y, lng: x } : null;
};
function getByHeader(row: Record<string, unknown>, aliases: string[], fallback?: unknown): unknown {
  const entries = Object.entries(row);
  for (const a of aliases) {
    const exact = entries.find(([k]) => normHeader(k) === normHeader(a));
    if (exact) return exact[1];
  }
  return fallback;
}
function rowValue(row: unknown[], obj: Record<string, unknown>, aliases: string[], index: number): unknown {
  return getByHeader(obj, aliases, row[index]);
}

export function buildGeoIndex(rows: unknown[][]): Map<string, GeoPoint> {
  const index = new Map<string, GeoPoint>();
  const header = (rows[0] ?? []).map(normHeader);
  const col = (aliases: string[], fallback: number) => {
    const found = header.findIndex(h => aliases.some(a => h === normHeader(a)));
    return found >= 0 ? found : fallback;
  };
  const districtI = col(["Новий район"], 3), communityI = col(["Громада"], 4);
  const settlementI = col(["населений пункт", "Населений пункт"], 5);
  const lngI = col(["Longitude"], 6), latI = col(["Latitude"], 7);
  for (const r of rows.slice(1)) {
    const settlement = normalizePlaceName(r[settlementI]);
    if (!settlement) continue;
    const point = validCoord(r[latI], r[lngI]);
    if (!point) continue;
    const community = clean(r[communityI]) || null, district = clean(r[districtI]) || null;
    const value = { ...point, community, district };
    index.set(settlement, value);
    if (community) index.set(settlement + "|" + normalizePlaceName(community), value);
  }
  return index;
}

export function transformCaseRows(rows: unknown[][], geo: Map<string, GeoPoint>): EnrichedCase[] {
  if (!rows.length) return [];
  const headers = rows[0]!.map(clean);
  const out: EnrichedCase[] = [];
  for (const values of rows.slice(1)) {
    const row = Object.fromEntries(headers.map((h, i) => [h, values[i]]));
    const id = clean(values[0] ?? getByHeader(row, ["Інд. № випадку"]));
    if (!id) continue;
    const registrationRegion = clean(rowValue(values, row, ["Область реєстрації випадку"], 1));
    const registrationDate = rowValue(values, row, ["Дата реєстрації екстреного повідомлення"], 2);
    const diagnosisDate = rowValue(values, row, ["Дата діагнозу"], 5);
    const finalDiagnosis = clean(rowValue(values, row, ["Остаточний діагноз"], 8));
    const finalDate = rowValue(values, row, ["Дата остаточного діагнозу"], 9);
    const classification = clean(rowValue(values, row, ["Заключна класифікація випадку"], 16));
    const status = clean(rowValue(values, row, ["Статус випадку"], 17));
    const classificationGroup = classify(status, classification);
    const reportYear = yearOf(finalDate) ?? yearOf(diagnosisDate) ?? yearOf(registrationDate);
    const isValidCase = status === "Закритий" && finalDiagnosis === "Хвороба Лайма" &&
      (registrationRegion === "Тернопільська обл." || registrationRegion === "") &&
      ["Підтверджений", "Ймовірний"].includes(classificationGroup);
    const settlement = clean(getByHeader(row, ["Населений пункт", "Місце проживання", "Населений пункт проживання"]));
    const communityRaw = clean(getByHeader(row, ["Громада", "Територіальна громада", "ОТГ", "ТГ"]));
    const lookup = normalizePlaceName(settlement);
    const matched = geo.get(lookup + (communityRaw ? "|" + normalizePlaceName(communityRaw) : "")) ?? geo.get(lookup);
    const rawAge = getByHeader(row, ["Вік"]);
    const age = rawAge == null || clean(rawAge) === "" ? null : Number(clean(rawAge).replace(",", "."));
    const lat = matched?.lat ?? null, lng = matched?.lng ?? null;
    out.push({
      date: parseDate(finalDate)?.toISOString().slice(0, 10) ?? (parseDate(diagnosisDate)?.toISOString().slice(0, 10) ?? parseDate(registrationDate)?.toISOString().slice(0, 10) ?? null),
      reportYear, diagnosis: finalDiagnosis, age: age != null && Number.isFinite(age) && age >= 0 ? age : null,
      district: matched?.district ?? (clean(getByHeader(row, ["Новий район", "Район", "Назва району"])) || null),
      community: matched?.community ?? (communityRaw || null),
      labResult: clean(getByHeader(row, ["Лабораторне дослідження 1. Результат тесту"])) || null,
      residenceType: null,
      classificationGroup, isValidCase, registrationRegion, status, settlement: settlement || null,
      lat, lng, geoMatched: Boolean(matched && lat != null && lng != null),
    });
  }
  return out;
}

export function selectCaseMode(rows: EnrichedCase[], mode: CaseMode = "valid"): EnrichedCase[] {
  if (mode === "valid") return rows.filter(r => r.isValidCase);
  if (mode === "possible") return rows.filter(r => r.classificationGroup === "Можливий");
  if (mode === "rejected") return rows.filter(r => r.classificationGroup === "Відхилений");
  return rows;
}

export type CaseDashboardPayload = {
  records: EnrichedCase[];
  metrics: {
    total: number;
    valid: number;
    geoMatched: number;
    withoutGeo: number;
    byYear: { year: number; total: number; valid: number }[];
    byDistrict: { name: string; total: number }[];
    byCommunity: { name: string; total: number }[];
    byClassification: { name: string; total: number }[];
  };
};

export function buildCaseDashboardPayload(allRows: EnrichedCase[], mode: CaseMode = "valid"): CaseDashboardPayload {
  const records = selectCaseMode(allRows, mode);
  const countBy = (key: (r: EnrichedCase) => string) => {
    const counts = new Map<string, number>();
    for (const row of records) {
      const value = key(row) || "Не визначено";
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return [...counts].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
  };
  const years = new Map<number, { year: number; total: number; valid: number }>();
  for (const row of allRows) {
    if (row.reportYear == null) continue;
    const item = years.get(row.reportYear) ?? { year: row.reportYear, total: 0, valid: 0 };
    item.total++;
    if (row.isValidCase) item.valid++;
    years.set(row.reportYear, item);
  }
  return {
    records,
    metrics: {
      total: records.length,
      valid: records.filter(r => r.isValidCase).length,
      geoMatched: records.filter(r => r.geoMatched).length,
      withoutGeo: records.filter(r => !r.geoMatched).length,
      byYear: [...years.values()].sort((a, b) => a.year - b.year),
      byDistrict: countBy(r => r.district ?? ""),
      byCommunity: countBy(r => r.community ?? ""),
      byClassification: countBy(r => r.classificationGroup),
    },
  };
}
