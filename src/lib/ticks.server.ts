import * as XLSX from "xlsx";
import { parseBiotopeSheet, type BiotopeRecord } from "./tick-map";
import { parseTickWorkbook, type TickData } from "./ticks";

// Fetch only explicitly allowlisted worksheets. Never request the whole tick workbook.
const SPREADSHEET_ID = "1MAf4zhI47uwgBPvr1rmgO5XxudPkDeHSLLes3p-uTII";
const BITES_GID = "445555054";
const ACTIVITY_GID = "2088454425";
const BIOTOPES_GID = "1009228838";
const ALLOWED_GIDS = new Set([BITES_GID, ACTIVITY_GID, BIOTOPES_GID]);

function worksheetCsvUrl(gid: string, label: string): string {
  if (!ALLOWED_GIDS.has(gid)) {
    throw new Error(`Unapproved worksheet requested for ${label}`);
  }
  const url = new URL(`https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/export`);
  url.searchParams.set("format", "csv");
  url.searchParams.set("gid", gid);
  return url.toString();
}

async function loadSheet(sourceUrl: string, label: string): Promise<unknown[][]> {
  const response = await fetch(sourceUrl, {
    headers: { Accept: "text/csv" },
    redirect: "follow",
  });
  if (!response.ok) {
    throw new Error(`Tick data source (${label}) fetch failed [${response.status}]`);
  }
  const csv = await response.text();
  // Google may return an HTML error page with HTTP 200.
  if (/^\s*<!doctype html|^\s*<html/i.test(csv)) {
    throw new Error(`Tick data source (${label}) did not return CSV; check Google Sheets link access`);
  }
  const workbook = XLSX.read(csv, { type: "string", raw: true, cellDates: false });
  const firstSheetName = workbook.SheetNames[0];
  const sheet = firstSheetName ? workbook.Sheets[firstSheetName] : undefined;
  if (!sheet) throw new Error(`Tick data source (${label}) returned an empty worksheet`);
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    raw: true,
  });
}

export async function loadTickData(): Promise<TickData> {
  const [bitesGrid, activityGrid] = await Promise.all([
    loadSheet(worksheetCsvUrl(BITES_GID, "Присмоктування кліщів"), "Присмоктування кліщів"),
    loadSheet(worksheetCsvUrl(ACTIVITY_GID, "Активність кліщів"), "Активність кліщів"),
  ]);
  return parseTickWorkbook(bitesGrid, activityGrid);
}

export async function loadBiotopeRecords(): Promise<BiotopeRecord[]> {
  const grid = await loadSheet(worksheetCsvUrl(BIOTOPES_GID, "Біотопи"), "Біотопи");
  return parseBiotopeSheet(grid);
}
