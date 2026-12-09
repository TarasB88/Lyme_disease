import { createServerFn } from "@tanstack/react-start";
import { loadCases, loadIndicators } from "./cases.server";
import { loadTickData } from "./ticks.server";
import { loadIncidenceData } from "./incidence.server";

export const getCases = createServerFn({ method: "GET" }).handler(async () => loadCases());
export const getIndicators = createServerFn({ method: "GET" }).handler(async () => {
  try { return { data: await loadIndicators(), unavailable: false }; }
  catch { return { data: [], unavailable: true }; }
});
export const getTickData = createServerFn({ method: "GET" }).handler(async () => loadTickData());
export const getIncidenceData = createServerFn({ method: "GET" }).handler(async () => loadIncidenceData());
