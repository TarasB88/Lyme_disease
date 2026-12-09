import { describe, expect, it } from "vitest";
import { communityView, forecastChartData } from "@/lib/dashboard-view";

describe("optional forecast", () => {
  const series = [{ month: "2026-12", total: 5 }];
  const forecast = [{ month: "2027-01", forecast: 8, lo: 2, hi: 14 }];
  it("keeps only observed data until the forecast is enabled", () => {
    expect(forecastChartData(series, forecast, false)).toEqual(series);
  });
  it("adds the forecast and its band when enabled, and removes them when disabled", () => {
    expect(forecastChartData(series, forecast, true)).toEqual([...series, { month: "2027-01", forecast: 8, band: [2, 14] }]);
    expect(forecastChartData(series, forecast, false)).toHaveLength(1);
  });
});

describe("community table", () => {
  const rows = [
    { community: "Тернопільська ОТГ", district: "Тернопільський", total: 10, medianAge: 40 },
    { community: "Бережанська ОТГ", district: "Тернопільський", total: 20, medianAge: null },
  ];
  it("searches names without case sensitivity and reports an empty result", () => {
    expect(communityView(rows, " ТЕРНОПІЛЬ ", "total", false)).toEqual([rows[0]]);
    expect(communityView(rows, "відсутня", "total", false)).toEqual([]);
  });
  it("sorts numbers both ways without changing the source", () => {
    expect(communityView(rows, "", "total", false).map((r) => r.total)).toEqual([20, 10]);
    expect(communityView(rows, "", "total", true).map((r) => r.total)).toEqual([10, 20]);
    expect(rows[0]?.total).toBe(10);
  });
  it("puts unknown ages last", () => {
    expect(communityView(rows, "", "medianAge", false).at(-1)?.medianAge).toBeNull();
  });
});