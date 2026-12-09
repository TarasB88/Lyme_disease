import { describe, expect, it } from "vitest";
import { applyFilters, ALL, defaultYear } from "@/lib/cases";
import { finalDiagnosisCase } from "@/lib/case-source";

const base = { years: [] as string[], months: [] as string[], district: ALL, community: ALL, age: ALL };
const r = (date: string, age: number) => ({ date, age, diagnosis: "Хвороба Лайма", district: null, community: null, labResult: null });

describe("filters", () => {
  it("filters by period and age group", () => {
    const rows = [r("2024-05-01", 10), r("2024-07-01", 45), r("2025-01-01", 70)];
    expect(applyFilters(rows, { ...base, years: ["2024"], months: ["06", "07", "08"] })).toHaveLength(1);
    expect(applyFilters(rows, { ...base, years: ["2024", "2025"] })).toHaveLength(3);
    expect(applyFilters(rows, { ...base, months: ["01", "05"] })).toHaveLength(2);
    expect(applyFilters(rows, { ...base, age: "60+" })).toHaveLength(1);
  });

  it("defaults to current year, else latest", () => {
    expect(defaultYear(["2024", "2026"], new Date("2026-03-01"))).toBe("2026");
    expect(defaultYear(["2023", "2024"], new Date("2026-03-01"))).toBe("2024");
  });
});

describe("finalDiagnosisCase", () => {
  it("resolves community and district aliases while keeping only aggregate-safe fields", () => {
    const result = finalDiagnosisCase({
      "Остаточний діагноз": "Хвороба Лайма",
      "Дата остаточного діагнозу": "08.06.2026",
      "Вік": 42,
      "Територіальна громада": "Борсуківська ОТГ",
      "Назва району": "Кременецький район",
      "Населений пункт": "с. Борсуки",
      "Адреса": "Не передавати це поле",
      "Номер карти": "Не передавати це поле",
    });

    expect(result).toMatchObject({
      date: "2026-06-08",
      age: 42,
      community: "Борсуківська ОТГ",
      district: "Кременецький район",
      residenceType: "rural",
    });
    expect(result).not.toHaveProperty("Адреса");
    expect(result).not.toHaveProperty("Номер карти");
  });

  it("rejects records with a diagnosis other than Lyme disease", () => {
    expect(finalDiagnosisCase({ "Остаточний діагноз": "Бореліоз неуточнений" })).toBeNull();
  });
});
