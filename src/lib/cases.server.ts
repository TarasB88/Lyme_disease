import type { CaseRecord } from "./cases";
import { createFinalDiagnosisCaseParser } from "./case-source";
import { consumeCsvStream } from "./csv";
import { parseIndicators } from "./indicators";

const CASES_CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vQDPtcbXxjUg1SFE_sW0AiiGcyNZHyeMVm6HAFb4C_KkEi6XjrQ2uNpcAokgsaPhe78XkWHWqDmQwmF/pub?output=csv";
const WORKBOOK_XLSX_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vQDPtcbXxjUg1SFE_sW0AiiGcyNZHyeMVm6HAFb4C_KkEi6XjrQ2uNpcAokgsaPhe78XkWHWqDmQwmF/pub?output=xlsx";

const CASES_CACHE_MS = 5 * 60_000;
let casesCache: { expiresAt: number; data: CaseRecord[] } | undefined;
let casesInFlight: Promise<CaseRecord[]> | undefined;

async function loadCasesFromCsv(): Promise<CaseRecord[]> {
  const response = await fetch(CASES_CSV_URL, {
    headers: { Accept: "text/csv" },
    redirect: "follow",
  });
  if (!response.ok) throw new Error(`Cases source fetch failed [${response.status}]`);
  if (!response.body) throw new Error("Cases source returned an empty response body");

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("text/html")) {
    throw new Error("Cases source returned HTML instead of CSV; check the published Google Sheet");
  }

  const records: CaseRecord[] = [];
  let parseRow: ReturnType<typeof createFinalDiagnosisCaseParser> | undefined;

  await consumeCsvStream(response.body, (row) => {
    if (!parseRow) {
      if (row.every((value) => !value.trim())) return;
      parseRow = createFinalDiagnosisCaseParser(row);
      return;
    }

    const record = parseRow(row);
    if (record) records.push(record);
  });

  if (!parseRow) throw new Error("Cases CSV is empty or does not contain a header row");
  return records;
}

/**
 * Cache only the allowlisted, de-identified output. Raw worksheet rows and personal
 * identifiers are processed one at a time and are never retained between requests.
 */
export async function loadCases(): Promise<CaseRecord[]> {
  const now = Date.now();
  if (casesCache && casesCache.expiresAt > now) return casesCache.data;
  if (casesInFlight) return casesInFlight;

  casesInFlight = loadCasesFromCsv()
    .then((data) => {
      casesCache = { data, expiresAt: Date.now() + CASES_CACHE_MS };
      return data;
    })
    .finally(() => {
      casesInFlight = undefined;
    });

  return casesInFlight;
}

async function loadWorkbook() {
  // Keep the comparatively heavy XLSX parser lazy: the main cases page reads only CSV.
  const XLSX = await import("xlsx");
  const response = await fetch(WORKBOOK_XLSX_URL);
  if (!response.ok) throw new Error(`Source fetch failed [${response.status}]`);
  const workbook = XLSX.read(new Uint8Array(await response.arrayBuffer()), {
    type: "array",
    cellDates: true,
  });
  return { XLSX, workbook };
}

export async function loadIndicators() {
  const { XLSX, workbook } = await loadWorkbook();
  const sheet = workbook.Sheets["Індикаторні"];
  if (!sheet) return [];
  return parseIndicators(
    XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: null }),
  );
}
