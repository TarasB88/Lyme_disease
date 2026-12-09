import { residenceType, type CaseRecord } from "./cases";

function normalizedHeader(value: string): string {
  return value.toLocaleLowerCase("uk")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[’'"]/g, "")
    .replace(/[^a-zа-яіїєґ0-9]+/gu, " ")
    .trim();
}

function field(row: Record<string, unknown>, aliases: string[]): unknown {
  for (const alias of aliases) {
    if (Object.prototype.hasOwnProperty.call(row, alias)) return row[alias];
  }
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const target = normalizedHeader(alias);
    const match = entries.find(([key]) => normalizedHeader(key) === target);
    if (match) return match[1];
  }
  return undefined;
}

function validIsoDate(candidate: string): string | null {
  const match = candidate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
    ? `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
    : null;
}

/** Accept Google Sheets CSV dates in ISO, Ukrainian, slash and timestamp formats. */
export function parseCaseDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return validIsoDate(`${value.getFullYear()}-${value.getMonth() + 1}-${value.getDate()}`);
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    // Google Sheets / Excel serial date (days since 1899-12-30).
    if (value > 20000 && value < 80000) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000);
      return validIsoDate(`${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`);
    }
    return null;
  }
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;

  const isoPrefix = raw.match(/^(\d{4}-\d{1,2}-\d{1,2})(?:[T ]|$)/);
  if (isoPrefix) return validIsoDate(isoPrefix[1]);

  const local = raw.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})(?:[ T,].*)?$/);
  if (local) return validIsoDate(`${local[3]}-${local[2]}-${local[1]}`);

  const us = raw.match(/^(\d{1,2})[\/](\d{1,2})[\/](\d{4})$/);
  if (us) return validIsoDate(`${us[3]}-${us[1]}-${us[2]}`);

  // Numeric serials may be exported as text by Google Sheets.
  if (/^\d{5}(?:\.\d+)?$/.test(raw)) return parseCaseDate(Number(raw));
  return null;
}

/** Only called on the server: return an allowlisted, aggregate-safe record. */
export function finalDiagnosisCase(row: Record<string, unknown>): CaseRecord | null {
  const diagnosis = String(field(row, ["Остаточний діагноз"]) ?? "").trim();
  if (diagnosis.toLocaleLowerCase("uk") !== "хвороба лайма") return null;
  const rawDate = field(row, ["Дата остаточного діагнозу", "Дата остаточного встановлення діагнозу"]);
  const date = parseCaseDate(rawDate);
  const str = (value: unknown) => value == null || value === "" ? null : String(value).trim();
  const rawAge = field(row, ["Вік"]);
  const age = rawAge == null || rawAge === "" ? null : Number(String(rawAge).replace(",", "."));
  return {
    date, diagnosis,
    age: age != null && Number.isFinite(age) && age >= 0 ? age : null,
    district: str(field(row, ["Район", "Назва району"])),
    community: str(field(row, ["ОТГ", "ТГ", "Територіальна громада", "Назва громади", "Громада"])),
    labResult: str(field(row, ["Лабораторне дослідження 1. Результат тесту"])),
    residenceType: residenceType(field(row, ["Населений пункт"])),
  };
}

/** Resolve spreadsheet columns once, then transform each CSV row into aggregate-safe fields. */
export function createFinalDiagnosisCaseParser(headers: string[]) {
  const normalizedHeaders = headers.map(normalizedHeader);
  const column = (aliases: string[]) => {
    for (const alias of aliases) {
      const direct = headers.indexOf(alias);
      if (direct >= 0) return direct;
    }
    for (const alias of aliases) {
      const match = normalizedHeaders.indexOf(normalizedHeader(alias));
      if (match >= 0) return match;
    }
    return -1;
  };

  const dateAliases = ["Дата остаточного діагнозу", "Дата остаточного встановлення діагнозу"];
  let dateIndex = column(dateAliases);
  if (dateIndex < 0) {
    dateIndex = normalizedHeaders.findIndex((header) =>
      header.includes("дата") && header.includes("остаточн") && header.includes("діагноз"),
    );
  }

  const columns = [
    ["Остаточний діагноз", column(["Остаточний діагноз"])],
    ["Дата остаточного діагнозу", dateIndex],
    ["Вік", column(["Вік"])],
    ["Район", column(["Район", "Назва району"])],
    ["ОТГ", column(["ОТГ", "ТГ", "Територіальна громада", "Назва громади", "Громада"])],
    ["Лабораторне дослідження 1. Результат тесту", column(["Лабораторне дослідження 1. Результат тесту"])],
    ["Населений пункт", column(["Населений пункт"])],
  ] as const;

  if (columns[0][1] < 0) throw new Error("CSV source does not contain the «Остаточний діагноз» column");

  return (values: string[]): CaseRecord | null => {
    const row: Record<string, unknown> = {};
    for (const [key, index] of columns) if (index >= 0) row[key] = values[index] ?? null;
    return finalDiagnosisCase(row);
  };
}
