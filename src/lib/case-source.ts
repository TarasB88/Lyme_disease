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

/** Only called on the server: return an allowlisted, aggregate-safe record. */
export function finalDiagnosisCase(row: Record<string, unknown>): CaseRecord | null {
  const diagnosis = String(field(row, ["Остаточний діагноз"]) ?? "").trim();
  if (diagnosis.toLocaleLowerCase("uk") !== "хвороба лайма") return null;
  const rawDate = field(row, ["Дата остаточного діагнозу"]);
  let date: string | null = null;
  if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
    date = `${rawDate.getFullYear()}-${String(rawDate.getMonth() + 1).padStart(2, "0")}-${String(rawDate.getDate()).padStart(2, "0")}`;
  } else if (typeof rawDate === "string") {
    const iso = rawDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const local = rawDate.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    const candidate = iso ? rawDate.trim() : local ? `${local[3]}-${local[2]}-${local[1]}` : null;
    if (candidate) {
      const parsed = new Date(`${candidate}T00:00:00Z`);
      if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === candidate) date = candidate;
    }
  }
  const str = (value: unknown) => value == null || value === "" ? null : String(value).trim();
  const rawAge = field(row, ["Вік"]);
  const age = rawAge == null || rawAge === "" ? null : Number(rawAge);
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

  const columns = [
    ["Остаточний діагноз", column(["Остаточний діагноз"])],
    ["Дата остаточного діагнозу", column(["Дата остаточного діагнозу"])],
    ["Вік", column(["Вік"])],
    ["Район", column(["Район", "Назва району"])],
    ["ОТГ", column(["ОТГ", "ТГ", "Територіальна громада", "Назва громади", "Громада"])],
    ["Лабораторне дослідження 1. Результат тесту", column(["Лабораторне дослідження 1. Результат тесту"])],
    ["Населений пункт", column(["Населений пункт"])],
  ] as const;

  if (columns[0][1] < 0) {
    throw new Error("CSV source does not contain the «Остаточний діагноз» column");
  }

  return (values: string[]): CaseRecord | null => {
    const row: Record<string, unknown> = {};
    for (const [key, index] of columns) {
      if (index >= 0) row[key] = values[index] ?? null;
    }
    return finalDiagnosisCase(row);
  };
}
