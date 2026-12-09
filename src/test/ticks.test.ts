import { describe, expect, it } from "vitest";
import { parseTickWorkbook } from "@/lib/ticks";

describe("parseTickWorkbook", () => {
  it("parses monthly attachment counts and ignores empty future year columns", () => {
    const bites = [
      ["№ з/п", "Місяць року", 2022, 2023, 2024],
      ["1.", "січень", 1, 0, null],
      ["2.", "лютий", 2, 3, null],
      [null, "Всього", 3, 3, 0],
    ];
    const result = parseTickWorkbook(bites, [["Рік", "Перший", "Останній", "Днів"]]);
    expect(result.biteYears).toEqual([{ year: 2022, total: 3 }, { year: 2023, total: 3 }]);
    expect(result.bites).toHaveLength(4);
    expect(result.bites.find((r) => r.year === 2023 && r.month === "січень")?.count).toBe(0);
  });

  it("parses bite counts and totals exported by Google Sheets as formatted text", () => {
    const bites = [
      ["№ з/п", "Місяць року", "2021", "2022"],
      ["1.", "січень", "1", "1 234"],
      ["2.", "лютий", "2,0", "0"],
      [null, "Всього", "3", "1 234"],
    ];
    const result = parseTickWorkbook(bites, []);
    expect(result.biteYears).toEqual([{ year: 2021, total: 3 }, { year: 2022, total: 1234 }]);
    expect(result.bites.map((row) => row.count)).toEqual([1, 2, 1234, 0]);
  });

  it("parses season duration when Google Sheets exports the numeric cell as formatted text", () => {
    const activity = [
      ["Рік", "Перший напад", "Останній напад", "Тривалість сезону"],
      [2021, "12.04.", "18.12.", "237 днів"],
      [2022, "15.04.", "16.12.", "339"],
      [2023, "20.04.", null, null],
    ];
    const result = parseTickWorkbook([["№", "Місяць"]], activity);
    expect(result.activity.map((row) => row.seasonDays)).toEqual([237, 339, null]);
  });

  it("preserves partial activity years and source date text", () => {
    const activity = [
      ["Рік", "Перший напад", "Останній напад", "Тривалість"],
      [2022, new Date("2026-03-20T00:00:00Z"), "29.Лис", 254],
      [2023, new Date("2026-03-08T00:00:00Z"), null, null],
      [2024, null, null, null],
    ];
    const result = parseTickWorkbook([["№", "Місяць"]], activity);
    expect(result.activity).toEqual([
      { year: 2022, firstAttackDate: "20.03.", lastAttackDate: "29.Лис", seasonDays: 254 },
      { year: 2023, firstAttackDate: "08.03.", lastAttackDate: null, seasonDays: null },
    ]);
  });
});
