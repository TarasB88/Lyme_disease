import { describe, expect, it } from "vitest";
import { annualObservationCount, forecastAnnualIndicator, parseIncidenceSheet } from "./incidence";

describe("parseIncidenceSheet", () => {
  it("parses year labels with Ukrainian suffixes and localized numeric values", () => {
    const result = parseIncidenceSheet([
      ["Населення", "Населення", "Рік", "Україна", "Інтенсивний", "Зміна", "Область", "Інтенсивний"],
      [1000, 100, "2022 р.", "1 200", "3,4", null, 40, "4,0"],
      [1010, 101, "2023 року", "1 300", "3,6", null, 45, "4,5"],
      [1020, 102, 2024, "1 400", "3,8", null, 50, "5,0"],
    ]);
    expect(result.map((row) => row.year)).toEqual([2022, 2023, 2024]);
    expect(result.map((row) => row.ukraineCases)).toEqual([1200, 1300, 1400]);
    expect(result.map((row) => row.oblastRate)).toEqual([4, 4.5, 5]);
  });

  it("merges separate rows for the same year without losing later populated values", () => {
    const result = parseIncidenceSheet([
      [null, null, "2022", null, null, null, null, null, null, 120],
      [null, null, "2022 р.", 1000, 2.5, null, 40, 4.2],
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].tickCount).toBe(120);
    expect(result[0].ukraineCases).toBe(1000);
    expect(result[0].oblastRate).toBe(4.2);
  });
});

describe("annual forecast", () => {
  const rows = [
    { year: 2021, ukrainePopulationThousands: null, oblastPopulation: null, ukraineCases: 100, ukraineRate: 1, ukraineChangePct: null, oblastCases: 10, oblastRate: 2, oblastChangePct: null, tickCount: null, tickCountChangePct: null, infectedTicksPct: null, infectedTicksChangePct: null },
    { year: 2022, ukrainePopulationThousands: null, oblastPopulation: null, ukraineCases: 110, ukraineRate: 1.1, ukraineChangePct: null, oblastCases: 12, oblastRate: 2.2, oblastChangePct: null, tickCount: null, tickCountChangePct: null, infectedTicksPct: null, infectedTicksChangePct: null },
    { year: 2023, ukrainePopulationThousands: null, oblastPopulation: null, ukraineCases: 120, ukraineRate: 1.2, ukraineChangePct: null, oblastCases: 14, oblastRate: 2.4, oblastChangePct: null, tickCount: null, tickCountChangePct: null, infectedTicksPct: null, infectedTicksChangePct: null },
  ];

  it("calculates next-year projections from multiple annual observations", () => {
    expect(forecastAnnualIndicator(rows, "ukraineCases", 2024)).toBe(130);
    expect(forecastAnnualIndicator(rows, "oblastRate", 2024)).toBeCloseTo(2.6);
    expect(annualObservationCount(rows, "ukraineCases")).toBe(3);
  });

  it("does not generate a five-year-window forecast from fewer than three observations", () => {
    expect(forecastAnnualIndicator(rows.slice(0, 2), "ukraineCases", 2023, 5)).toBeNull();
  });

  it("requires at least five observations for the fifteen-year window", () => {
    expect(forecastAnnualIndicator(rows, "ukraineCases", 2024, 15)).toBeNull();
    const extended = [...rows, ...[2024, 2025].map((year, index) => ({ ...rows[0], year, ukraineCases: 130 + index * 10 }))];
    expect(forecastAnnualIndicator(extended, "ukraineCases", 2026, 15)).toBe(150);
  });
});
