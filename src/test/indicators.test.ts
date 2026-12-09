import { describe, expect, it } from "vitest";
import { filterIndicatorYears, indicatorBasis, indicatorYears, parseIndicators, type Indicator } from "@/lib/indicators";
const row = (group: string, name: string, count: number, reportedValue: number, year = 2021): Indicator => ({ group, name, count, reportedValue, year, unit: "%" });
const reference = [row("Всього", "Кількість хворих та підозрілих на Лайм-бореліози", 123, 11.9), row("Підтверджені", "Підтверджені випадки Хвороби Лайма", 107, 87)];
describe("annual indicator methodology", () => {
  it("keeps independent numbered indicators outside the preceding structure", () => {
    const data = parseIndicators([["№", "Назва", 2021, null], [null, null, "абс", "%"], ["10", "Територія:", "абс", "%"], [null, "- село", 35, 28.5], [10.1, "Підтверджені випадки Хвороби Лайма", 107, 87], ["11", "Діагноз підтверджено лабораторно", 78, 72.9]]);
    expect(data.map((r) => r.group)).toEqual(["Територія", "Підтверджені випадки Хвороби Лайма", "Діагноз підтверджено лабораторно"]);
  });
  it("uses different annual denominators for sex and infection territory", () => {
    const data = [...reference, row("Стать", "чоловіки", 29, 27.1), row("Стать", "жінки", 78, 72.9), row("Територія", "місто", 53, 43.1), row("Територія", "село", 35, 28.5), row("Територія", "ліс", 8, 6.5), row("Територія", "не встановлено", 27, 21.9)];
    expect(indicatorBasis(data, "Стать", 2021).denominator).toBe(107);
    expect(indicatorBasis(data, "Територія", 2021).denominator).toBe(123);
  });
  it("does not normalize incomplete categories to a false 100 percent", () => {
    const data = [row("Підтверджені", "Підтверджені випадки Хвороби Лайма", 184, 71.9, 2018), row("Соціальний склад", "ризик", 17, 9.2, 2018), row("Соціальний склад", "працівники", 41, 22.3, 2018), row("Соціальний склад", "непрацюючі", 115, 62.5, 2018)];
    expect(indicatorBasis(data, "Соціальний склад", 2018)).toMatchObject({ denominator: 184, remainder: 11, validated: true });
  });
  it("rejects inconsistent percentages and unknown denominators", () => {
    expect(indicatorBasis([row("Нова", "А", 20, 90), row("Нова", "Б", 30, 10)], "Нова", 2021).validated).toBe(false);
  });
  it("never treats a per-100k rate as a percentage or inferred population", () => {
    expect(indicatorBasis([{ ...reference[0], group: "Рівень", name: "Рівень", year: 2021, count: 123, reportedValue: 11.9, unit: "на 100 тис." }], "Рівень", 2021).denominator).toBeNull();
  });
  it("discovers new years and groups and filters multiple years independently", () => {
    const data = parseIndicators([["№", "Назва", 2021, null, 2026, null, 2027, null], [null, null, "абс", "%"], ["1", "Нова група:", "абс", "%"], [null, "- категорія", 5, 100, 6, 100, 7, 100]]);
    expect(indicatorYears(data)).toEqual([2021, 2026, 2027]);
    expect(filterIndicatorYears(data, [2021, 2027]).map((r) => r.count)).toEqual([5, 7]);
    expect(filterIndicatorYears(data, [])).toHaveLength(3);
  });
});