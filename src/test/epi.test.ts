import { describe, expect, it } from "vitest";
import { seasonalForecast, epiBrief, epidemiologicalMetrics } from "@/lib/epi";
import { ALL, type Filters } from "@/lib/cases";

const rec = (date: string) => ({ date, age: 30, diagnosis: "Хвороба Лайма", district: null, community: "А", labResult: null, residenceType: null });

describe("seasonalForecast", () => {
  it("averages the same month over prior years", () => {
    const rows = [rec("2023-05-01"), rec("2023-05-02"), rec("2024-05-01"), rec("2024-05-03"), rec("2024-05-04"), rec("2024-05-06")];
    const f = seasonalForecast(rows, "2025-04", 1);
    expect(f[0]).toMatchObject({ month: "2025-05", forecast: 3 });
    expect(f[0]!.lo).toBeLessThan(3);
  });
  it("skips months with fewer than two prior years", () => {
    expect(seasonalForecast([rec("2024-05-01")], "2025-04", 1)).toEqual([]);
  });
});

describe("epiBrief", () => {
  it("reports year-over-year change", () => {
    expect(epiBrief([rec("2025-05-01"), rec("2025-05-02")], [rec("2024-05-01")]).join(" ")).toContain("зростання на 100%");
  });
});

describe("epidemiologicalMetrics", () => {
  const filters: Filters = { years: ["2025"], months: ["05"], district: ALL, community: ALL, age: ALL };

  it("compares identical calendar periods year over year and latest months month over month", () => {
    const rows = [
      rec("2024-05-01"), rec("2024-05-02"),
      rec("2025-05-01"), rec("2025-05-02"), rec("2025-05-03"),
      rec("2025-06-01"), rec("2025-06-02"), rec("2025-07-01"),
    ];
    const m = epidemiologicalMetrics(rows, rows.filter((r) => r.date?.startsWith("2025-05")), filters);
    expect(m.currentPeriod).toBe(3);
    expect(m.previousPeriod).toBe(2);
    expect(m.yearChange).toBe(50);
    expect(m.month).toBe("2025-07");
    expect(m.previousMonth).toBe("2025-06");
    expect(m.monthChange).toBe(-50);
  });

  it("does not report a percentage change from a zero baseline", () => {
    const rows = [rec("2025-05-01")];
    const m = epidemiologicalMetrics(rows, rows, filters);
    expect(m.yearChange).toBeNull();
  });

  it("compares a current partial year only through its latest observed month", () => {
    const rows = [
      rec("2024-05-01"), rec("2024-08-01"), rec("2024-12-01"),
      rec("2025-05-01"), rec("2025-06-01"), rec("2025-06-02"),
    ];
    const allMonths: Filters = { ...filters, months: [] };
    const m = epidemiologicalMetrics(rows, rows.filter((r) => r.date?.startsWith("2025")), allMonths);
    expect(m.currentPeriod).toBe(3);
    expect(m.previousPeriod).toBe(1);
    expect(m.yearChange).toBe(200);
  });
});
