import type { CaseRecord } from "./cases";
import { finalDiagnosisCase } from "./case-source";
import { parseIndicators } from "./indicators";

const WORKBOOK_XLSX_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vQDPtcbXxjUg1SFE_sW0AiiGcyNZHyeMVm6HAFb4C_KkEi6XjrQ2uNpcAokgsaPhe78XkWHWqDmQwmF/pub?output=xlsx";

const CASES_CACHE_MS = 5 * 60_000;
let casesCache: { expiresAt: number; data: CaseRecord[] } | undefined;
let casesInFlight: Promise<CaseRecord[]> | undefined;

async function loadWorkbook() {
  // Keep XLSX lazy-loaded so the parser is not part of the initial module evaluation.
  const XLSX = await import("xlsx");
  const response = await fetch(WORKBOOK_XLSX_URL, { redirect: "follow" });
  if (!response.ok) throw new Error(`Source fetch failed [${response.status}]`);
  const workbook = XLSX.read(new Uint8Array(await response.arrayBuffer()), {
    type: "array",
    cellDates: true,
  });
  return { XLSX, workbook };
}

/**
 * Read the original «Випадки» worksheet, as in the source dashboard.
 * XLSX cellDates preserves actual spreadsheet date cells as Date objects.
 * Only allowlisted, de-identified fields leave the server.
 */
async function loadCasesFromWorkbook(): Promise<CaseRecord[]> {
  const { XLSX, workbook } = await loadWorkbook();
  const sheet = workbook.Sheets["Випадки"];
  if (!sheet) throw new Error("Sheet «Випадки» not found in the published workbook");

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });
  return rows
    .map(finalDiagnosisCase)
    .filter((row): row is CaseRecord => row !== null)
    .sort((a, b) =>
      a.diagnosis.localeCompare(b.diagnosis, "uk") ||
      (b.date ?? "").localeCompare(a.date ?? ""),
    );
}

/**
 * Cache only the allowlisted, de-identified output. Raw worksheet rows and personal
 * identifiers are processed in memory for this request and are never cached.
 */
export async function loadCases(): Promise<CaseRecord[]> {
  const now = Date.now();
  if (casesCache && casesCache.expiresAt > now) return casesCache.data;
  if (casesInFlight) return casesInFlight;

  casesInFlight = loadCasesFromWorkbook()
    .then((data) => {
      casesCache = { data, expiresAt: Date.now() + CASES_CACHE_MS };
      return data;
    })
    .finally(() => {
      casesInFlight = undefined;
    });

  return casesInFlight;
}

export async function loadIndicators() {
  const { XLSX, workbook } = await loadWorkbook();
  const sheet = workbook.Sheets["Індикаторні"];
  if (!sheet) return [];
  return parseIndicators(
    XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: null }),
  );
}
