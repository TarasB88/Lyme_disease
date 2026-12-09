import { describe, expect, it } from "vitest";
import { createFinalDiagnosisCaseParser, parseCaseDate } from "./case-source";

describe("final diagnosis CSV parser", () => {
  it("resolves alternate headers once and returns only allowlisted case fields", () => {
    const parse = createFinalDiagnosisCaseParser([
      "Остаточний діагноз",
      "Дата остаточного діагнозу",
      "Вік",
      "Назва району",
      "Територіальна громада",
      "Лабораторне дослідження 1. Результат тесту",
      "Населений пункт",
      "ПІБ",
      "Адреса",
    ]);

    expect(parse([
      "Хвороба Лайма",
      "09.06.2026",
      "42",
      "Тернопільський район",
      "Тернопільська міська громада",
      "Позитивний",
      "м. Тернопіль",
      "Тестовий запис",
      "Не передавати",
    ])).toEqual({
      date: "2026-06-09",
      age: 42,
      diagnosis: "Хвороба Лайма",
      district: "Тернопільський район",
      community: "Тернопільська міська громада",
      labResult: "Позитивний",
      residenceType: "urban",
    });
  });

  it("finds a diagnosis date column with an extended header", () => {
    const parse = createFinalDiagnosisCaseParser(["Остаточний діагноз", "Дата остаточного діагнозу (дата встановлення)"]);
    expect(parse(["Хвороба Лайма", "09.06.2026 00:00:00"])?.date).toBe("2026-06-09");
  });

  it("ignores rows without a final Lyme disease diagnosis", () => {
    const parse = createFinalDiagnosisCaseParser(["Остаточний діагноз"]);
    expect(parse(["Укус кліща"])).toBeNull();
  });
});


describe("Google Sheets date formats", () => {
  it.each([
    ["2026-06-09", "2026-06-09"],
    ["09.06.2026", "2026-06-09"],
    ["09.06.2026 00:00:00", "2026-06-09"],
    ["9/6/2026, 12:00:00 AM", "2026-06-09"],
    ["9/6/2026", "2026-06-09"],
    ["2026-06-09T00:00:00.000Z", "2026-06-09"],
    [new Date("2026-06-09T00:00:00.000Z"), "2026-06-09"],
    ["not a date", null],
  ])("parses %s as %s", (input, expected) => {
    expect(parseCaseDate(input)).toBe(expected);
  });
});
