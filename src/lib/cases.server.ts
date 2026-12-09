import type { EnrichedCase, CaseMode } from "./lyme-data";
import { buildCaseDashboardPayload, buildGeoIndex, type CaseDashboardPayload, transformCaseRows } from "./lyme-data";
import { parseIndicators } from "./indicators";

const WORKBOOK_XLSX_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vQDPtcbXxjUg1SFE_sW0AiiGcyNZHyeMVm6HAFb4C_KkEi6XjrQ2uNpcAokgsaPhe78XkWHWqDmQwmF/pub?output=xlsx";

const CACHE_TTL_MS = 10 * 60_000;
let casesCache: { expiresAt: number; data: EnrichedCase[] } | undefined;
let casesInFlight: Promise<EnrichedCase[]> | undefined;

async function loadWorkbook() {
  const XLSX = await import("xlsx");
  const response = await fetch(WORKBOOK_XLSX_URL, { redirect: "follow" });
  if (!response.ok) throw new Error(`Google Sheets fetch failed [${response.status}]`);
  const workbook = XLSX.read(new Uint8Array(await response.arrayBuffer()), {
    type: "array",
    cellDates: true,
  });
  return { XLSX, workbook };
}

async function loadAllCases(): Promise<EnrichedCase[]> {
  const { XLSX, workbook } = await loadWorkbook();
  const casesSheet = workbook.Sheets["Випадки"];
  if (!casesSheet) throw new Error("У книзі Data_Lyme не знайдено вкладку «Випадки»");

  const geoSheetName = workbook.SheetNames.find((name) =>
    name.toLocaleLowerCase("uk").replace(/ё/g, "е").includes("перелік ензоотичних тер"),
  );
  const geoRows = geoSheetName
    ? XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[geoSheetName]!, { header: 1, defval: null })
    : [];
  const geoIndex = buildGeoIndex(geoRows);
  const caseRows = XLSX.utils.sheet_to_json<unknown[]>(casesSheet, { header: 1, defval: null, raw: true });
  return transformCaseRows(caseRows, geoIndex);
}

/** Cache only validated, allowlisted records; raw IDs and source rows are never returned. */
export async function loadCases(mode: CaseMode = "valid", forceRefresh = false): Promise<CaseDashboardPayload> {
  const now = Date.now();
  if (!forceRefresh && casesCache && casesCache.expiresAt > now) {
    return buildCaseDashboardPayload(casesCache.data, mode);
  }
  if (!forceRefresh && casesInFlight) return buildCaseDashboardPayload(await casesInFlight, mode);

  casesInFlight = loadAllCases()
    .then((data) => {
      casesCache = { data, expiresAt: Date.now() + CACHE_TTL_MS };
      return data;
    })
    .finally(() => { casesInFlight = undefined; });

  return buildCaseDashboardPayload(await casesInFlight, mode);
}

export async function loadIndicators() {
  const { XLSX, workbook } = await loadWorkbook();
  const sheet = workbook.Sheets["Індикаторні"];
  if (!sheet) return [];
  return parseIndicators(XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: null }));
}
