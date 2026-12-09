import * as XLSX from "xlsx";
import type { CaseRecord } from "./cases";
import { finalDiagnosisCase } from "./case-source";
import { parseIndicators } from "./indicators";

const SOURCE_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vQDPtcbXxjUg1SFE_sW0AiiGcyNZHyeMVm6HAFb4C_KkEi6XjrQ2uNpcAokgsaPhe78XkWHWqDmQwmF/pub?output=xlsx";


async function loadWorkbook() {
  const res = await fetch(SOURCE_URL);
  if (!res.ok) throw new Error(`Source fetch failed [${res.status}]`);
  return XLSX.read(new Uint8Array(await res.arrayBuffer()), { type: "array", cellDates: true });
}

export async function loadIndicators() {
  const wb = await loadWorkbook();
  const sheet = wb.Sheets["Індикаторні"];
  if (!sheet) return [];
  return parseIndicators(XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: null }));
}

// Only aggregate-safe fields leave the server: no street, house, apartment, birth date, settlement or case ID.
export async function loadCases(): Promise<CaseRecord[]> {
  const wb = await loadWorkbook();
  const sheet = wb.Sheets["Випадки"];
  if (!sheet) throw new Error("Sheet «Випадки» not found");
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });
  return rows.map(finalDiagnosisCase).filter((row): row is CaseRecord => row !== null)
    .sort((a, b) => a.diagnosis.localeCompare(b.diagnosis, "uk") || (b.date ?? "").localeCompare(a.date ?? ""));
}
