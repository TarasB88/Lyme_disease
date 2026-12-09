import { describe, expect, it } from "vitest";
import { indicatorYears, parseIndicators } from "./indicators";

describe("parseIndicators", () => {
  it("keeps numeric annual columns from the original cross-tab layout", () => {
    const grid: unknown[][] = [
      ["№", "Показник", 2024, "%", 2025, "%"],
      ["", "", "абс", "", "абс", ""],
      [1, "Кількість хворих", 120, 2.1, 135, 2.3],
    ];

    const result = parseIndicators(grid);
    expect(indicatorYears(result)).toEqual([2024, 2025]);
    expect(result.map((item) => item.count)).toEqual([120, 135]);
  });

  it("parses text years and localized numeric values", () => {
    const grid: unknown[][] = [
      ["№", "Показник", "2024 р.", "%", "2025", "%", "2026 року", "%"],
      ["", "", "абс", "", "абс", "", "абс", ""],
      [1, "Кількість хворих", "1 234", "3,2", "1 345", "3,4", "1 456", "3,6"],
    ];

    const result = parseIndicators(grid);
    expect(indicatorYears(result)).toEqual([2024, 2025, 2026]);
    expect(result.map((item) => item.count)).toEqual([1234, 1345, 1456]);
    expect(result.map((item) => item.reportedValue)).toEqual([3.2, 3.4, 3.6]);
  });

  it("finds the year header when a title row is inserted above it", () => {
    const grid: unknown[][] = [
      ["Річні індикаторні показники"],
      ["№", "Показник", 2025, "%", 2026, "%"],
      ["", "", "абс", "", "абс", ""],
      [1, "Кількість хворих", 80, 1.9, 95, 2.0],
    ];

    const result = parseIndicators(grid);
    expect(indicatorYears(result)).toEqual([2025, 2026]);
    expect(result.map((item) => item.count)).toEqual([80, 95]);
  });
});
