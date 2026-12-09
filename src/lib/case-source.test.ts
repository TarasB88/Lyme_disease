import { describe, expect, it } from "vitest";
import { createFinalDiagnosisCaseParser } from "./case-source";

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

  it("ignores rows without a final Lyme disease diagnosis", () => {
    const parse = createFinalDiagnosisCaseParser(["Остаточний діагноз"]);
    expect(parse(["Укус кліща"])).toBeNull();
  });
});
