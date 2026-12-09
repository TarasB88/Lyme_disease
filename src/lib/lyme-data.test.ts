import { describe, expect, it } from "vitest";
import { buildGeoIndex, normalizePlaceName, selectCaseMode, transformCaseRows } from "./lyme-data";

const caseHeaders = [
  "Інд. № випадку", "Область реєстрації випадку", "Дата реєстрації екстреного повідомлення",
  "x", "x", "Дата діагнозу", "x", "x", "Остаточний діагноз", "Дата остаточного діагнозу",
  "Населений пункт", "Громада", "Населений пункт", "Громада", "x", "x", "x", "x", "Заключна класифікація випадку", "Статус випадку",
];
function caseRow(id: string, patch: Record<number, unknown> = {}) {
  const row: unknown[] = Array(18).fill("");
  row[0] = id; row[1] = "Тернопільська обл."; row[2] = "01.01.2024";
  row[5] = "02.01.2024"; row[8] = "Хвороба Лайма"; row[9] = "03.01.2024";
  row[10] = "с. Нараїв"; row[11] = "Нараївська";
  row[16] = "Підтверджений випадок"; row[17] = "Закритий";
  for (const [key, value] of Object.entries(patch)) row[Number(key)] = value;
  return row;
}
const geoHeaders = ["", "", "", "Новий район", "Громада", "населений пункт", "Longitude", "Latitude"];
const geoRows = [geoHeaders, ["", "", "", "Тернопільський район", "Нараївська", "с.Нараїв", 25.1, 49.6]];

describe("Lyme epidemiological transformation", () => {
  it("normalizes settlement prefixes and whitespace", () => {
    expect(normalizePlaceName("с.Нараїв")).toBe(normalizePlaceName("с. Нараїв"));
    expect(normalizePlaceName("с-ще Велика Березовиця")).toBe("смт велика березовиця");
    expect(normalizePlaceName("х. Підліс")).toBe("х. підліс");
  });

  it("drops blank IDs and applies the official valid-case rule", () => {
    const rows = [caseHeaders, caseRow("001"), caseRow(""), caseRow("002", { 17: "Відкритий" }), caseRow("003", { 16: "Можливий випадок" })];
    const transformed = transformCaseRows(rows, buildGeoIndex(geoRows));
    expect(transformed).toHaveLength(3);
    expect(selectCaseMode(transformed, "valid")).toHaveLength(1);
    expect(selectCaseMode(transformed, "possible")).toHaveLength(1);
    expect(transformed[0]?.reportYear).toBe(2024);
  });

  it("uses fallback date hierarchy and attaches only valid WGS84 coordinates", () => {
    const rows = [caseHeaders, caseRow("001", { 9: "bad", 5: "04.05.2025 12:30:00", 10: "с.Нараїв" })];
    const transformed = transformCaseRows(rows, buildGeoIndex(geoRows));
    expect(transformed[0]?.reportYear).toBe(2025);
    expect(transformed[0]?.geoMatched).toBe(true);
    expect(transformed[0]?.lat).toBe(49.6);
    expect(transformed[0]?.lng).toBe(25.1);
    const invalidGeo = buildGeoIndex([geoHeaders, ["", "", "", "Район", "Громада", "с.Нараїв", 49.6, 25.1]]);
    expect(transformCaseRows(rows, invalidGeo)[0]?.geoMatched).toBe(false);
  });
});
