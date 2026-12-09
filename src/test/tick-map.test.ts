import { describe, expect, it } from "vitest";
import {
  BIOTOPE_DENSITY_COLORS,
  biotopeCommunityKey,
  biotopeDensityClass,
  biotopeDensityColor,
  countBiotopesByCommunity,
  parseBiotopeSheet,
} from "@/lib/tick-map";

describe("parseBiotopeSheet", () => {
  it("parses the settlement and community into separate fields", () => {
    const result = parseBiotopeSheet([
      ["Назва біотопу", "Тип біотопу", "Населений пункт", "Територіальна громада", "Дата", "Широта", "Довгота"],
      ["Лісова галявина", "Лісовий", "с. Великі Гаї", "Великогаївська ОТГ", "12.05.2026", 49.55321, 25.59472],
    ]);

    expect(result[0]).toMatchObject({
      id: "2",
      name: "Лісова галявина",
      habitat: "Лісовий",
      locality: "с. Великі Гаї",
      settlement: "с. Великі Гаї",
      community: "Великогаївська ОТГ",
      date: "12.05.2026",
      latitude: 49.55321,
      longitude: 25.59472,
    });
  });

  it("retains rows without valid coordinates for community counts", () => {
    const result = parseBiotopeSheet([
      ["Назва", "Населений пункт", "Громада", "Широта", "Довгота"],
      ["Є координати", "с. А", "А ОТГ", 49.5, 25.6],
      ["Без координат", "с. А", "А ОТГ", null, null],
      ["Без громади", "м. Б", null, 190, 300],
    ]);

    expect(result).toHaveLength(3);
    expect(result[0]?.latitude).toBe(49.5);
    expect(result[1]).toMatchObject({ latitude: null, longitude: null, community: "А ОТГ", settlement: "с. А" });
    expect(result[2]?.community).toBeNull();
  });

  it("parses a combined GPS coordinate cell and corrects reversed Ukrainian coordinates", () => {
    const result = parseBiotopeSheet([
      ["Точка", "GPS-координати"],
      ["Точка A", "25,60000; 49,50000"],
    ]);

    expect(result[0]).toMatchObject({ latitude: 49.5, longitude: 25.6 });
  });

  it("returns an empty list for an empty sheet", () => {
    expect(parseBiotopeSheet([])).toEqual([]);
  });
});

describe("biotope counts by community", () => {
  const rows = parseBiotopeSheet([
    ["Назва", "Населений пункт", "Територіальна громада", "Широта", "Довгота"],
    ["Точка 1", "с. А", "Борсуківська ОТГ", 49.5, 25.6],
    ["Точка 2", "с. Б", "Борсуківська громада", null, null],
    ["Точка 3", "с. В", "Великогаївська ОТГ", 49.4, 25.5],
  ]);

  it("normalizes spreadsheet community names to GeoJSON join keys", () => {
    expect(biotopeCommunityKey("Борсуківська ОТГ")).toBe("борсуківська");
    expect(biotopeCommunityKey("Борсуківська громада")).toBe("борсуківська");
  });

  it("counts all records by community, including records without coordinates", () => {
    expect(countBiotopesByCommunity(rows)).toEqual([
      { key: "борсуківська", community: "Борсуківська ОТГ", count: 2 },
      { key: "великогаївська", community: "Великогаївська ОТГ", count: 1 },
    ]);
  });

  it("uses a green-yellow-red scale based on the community maximum", () => {
    expect(biotopeDensityClass(0, 10)).toBe(0);
    expect(biotopeDensityClass(10, 10)).toBe(5);
    expect(biotopeDensityColor(0, 10)).toBe(BIOTOPE_DENSITY_COLORS[0]);
    expect(biotopeDensityColor(10, 10)).toBe(BIOTOPE_DENSITY_COLORS[5]);
  });
});
