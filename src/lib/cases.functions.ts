import { createServerFn } from "@tanstack/react-start";
import { loadCases, loadIndicators } from "./cases.server";
import type { CaseMode } from "./lyme-data";
import { loadTickData } from "./ticks.server";
import { loadIncidenceData } from "./incidence.server";

type CasesRequest = { mode?: CaseMode; forceRefresh?: boolean };

export const getCases = createServerFn({ method: "GET" })
  .inputValidator((data: CasesRequest) => data)
  .handler(async ({ data }) => loadCases(data.mode ?? "valid", data.forceRefresh ?? false));

export const getIndicators = createServerFn({ method: "GET" }).handler(async () => {
  try { return { data: await loadIndicators(), unavailable: false }; }
  catch { return { data: [], unavailable: true }; }
});
export const getTickData = createServerFn({ method: "GET" }).handler(async () => loadTickData());
export const getIncidenceData = createServerFn({ method: "GET" }).handler(async () => loadIncidenceData());
