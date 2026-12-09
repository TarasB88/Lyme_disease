import * as XLSX from "xlsx";
import { parseIncidenceSheet, type IncidenceYear } from "./incidence";

const SPREADSHEET_ID = "1MAf4zhI47uwgBPvr1rmgO5XxudPkDeHSLLes3p-uTII";
const INCIDENCE_GID = "1502527872";

export async function loadIncidenceData(): Promise<IncidenceYear[]> {
  const url = new URL(`https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/export`);
  url.searchParams.set("format", "csv");
  url.searchParams.set("gid", INCIDENCE_GID);
  const response = await fetch(url, { headers: { Accept: "text/csv" }, redirect: "follow" });
  if (!response.ok) throw new Error(`Incidence source fetch failed [${response.status}]`);
  const csv = await response.text();
  if (/^\s*<!doctype html|^\s*<html/i.test(csv)) throw new Error("Google Sheets did not return CSV; check worksheet sharing");
  const workbook = XLSX.read(csv, { type: "string", raw: true });
  const name = workbook.SheetNames[0];
  const sheet = name ? workbook.Sheets[name] : undefined;
  if (!sheet) throw new Error("Incidence worksheet is empty");
  return parseIncidenceSheet(XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: null, raw: true }));
}
