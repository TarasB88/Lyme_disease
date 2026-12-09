export type BiotopeRecord = {
  id: string;
  name: string;
  habitat: string | null;
  locality: string | null;
  settlement: string | null;
  community: string | null;
  date: string | null;
  notes: string | null;
  latitude: number | null;
  longitude: number | null;
};

export type BiotopeCommunityCount = {
  key: string;
  community: string;
  count: number;
};

export type TickMapData = {
  biotopes: BiotopeRecord[];
  biotopesUnavailable: boolean;
};

const textCell = (value: unknown): string => {
  if (value == null) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toLocaleDateString("uk-UA");
  return String(value).replace(/[\u00a0\u202f]/g, " ").trim().replace(/\s+/g, " ");
};

const headerKey = (value: unknown): string =>
  textCell(value).toLocaleLowerCase("uk")
    .replace(/[’'"]/g, "")
    .replace(/[^a-zа-яіїєґ0-9]+/gu, " ")
    .trim();

function findColumn(headers: string[], pattern: RegExp, excluded: number[] = []): number {
  return headers.findIndex((header, index) => !excluded.includes(index) && pattern.test(header));
}

/** Normalized first-word join key for spreadsheet community names and GeoJSON boundary keys. */
export function biotopeCommunityKey(value: string): string {
  return headerKey(value).split(" ")[0] ?? "";
}

/** Count every biotope by community, including records that do not have map coordinates. */
export function countBiotopesByCommunity(records: BiotopeRecord[]): BiotopeCommunityCount[] {
  const counts = new Map<string, BiotopeCommunityCount>();
  for (const row of records) {
    if (!row.community?.trim()) continue;
    const key = biotopeCommunityKey(row.community);
    if (!key) continue;
    const current = counts.get(key) ?? { key, community: row.community.trim(), count: 0 };
    current.count += 1;
    counts.set(key, current);
  }
  return [...counts.values()].sort((a, b) => a.community.localeCompare(b.community, "uk"));
}

/** Square-root scale keeps low-frequency communities visible while preserving a green-yellow-red progression. */
export function biotopeDensityClass(count: number, maximum: number): number {
  if (count <= 0 || maximum <= 0) return 0;
  return Math.min(5, Math.max(1, Math.ceil(Math.sqrt(count / maximum) * 5)));
}

export const BIOTOPE_DENSITY_COLORS = [
  "#f1f5f9",
  "#e5f5e0",
  "#a1d99b",
  "#fff2a8",
  "#fdae6b",
  "#e65555",
] as const;

export function biotopeDensityColor(count: number, maximum: number): string {
  return BIOTOPE_DENSITY_COLORS[biotopeDensityClass(count, maximum)]!;
}

function coordinateValue(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const raw = textCell(value);
  if (!raw) return null;
  const match = raw.replace(/,/g, ".").match(/[+-]?\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function coordinatePair(value: unknown): [number | null, number | null] {
  const raw = textCell(value);
  if (!raw) return [null, null];
  const matches = raw.match(/[+-]?\d{1,3}(?:[.,]\d+)?/g) ?? [];
  if (matches.length < 2) return [null, null];
  const first = Number(matches[0]!.replace(",", "."));
  const second = Number(matches[1]!.replace(",", "."));
  if (!Number.isFinite(first) || !Number.isFinite(second)) return [null, null];
  return [first, second];
}

function normalizeCoordinates(first: number | null, second: number | null): [number | null, number | null] {
  if (first == null || second == null) return [null, null];
  let latitude = first;
  let longitude = second;
  if (latitude >= 20 && latitude <= 35 && longitude >= 44 && longitude <= 55) {
    [latitude, longitude] = [longitude, latitude];
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return [null, null];
  return [latitude, longitude];
}

/** Parse biotope records. Rows without coordinates are retained for community counts. */
export function parseBiotopeSheet(grid: unknown[][]): BiotopeRecord[] {
  if (!grid.length) return [];

  const candidateRows = grid.slice(0, Math.min(grid.length, 12));
  let headerIndex = 0;
  let bestScore = -1;
  candidateRows.forEach((row, index) => {
    const headers = row.map(headerKey);
    const hasLatitude = headers.some((header) => /\b(?:lat|latitude)\b|широт/.test(header));
    const hasLongitude = headers.some((header) => /\b(?:lon|lng|longitude)\b|довгот/.test(header));
    const hasPair = headers.some((header) => /координат|gps|геоточ|geo point|широт.*довгот|lat.*lon/.test(header));
    const hasSettlement = headers.some((header) => /населен|settlement/.test(header));
    const hasCommunity = headers.some((header) => /\b(?:отг|тг)\b|територіальн.*громад|community|громад/.test(header));
    const score = (hasLatitude ? 3 : 0) + (hasLongitude ? 3 : 0) + (hasPair ? 4 : 0)
      + (hasSettlement ? 2 : 0) + (hasCommunity ? 2 : 0)
      + headers.filter((header) => /назва|біотоп|місц|local|date|дата|тип|habitat/.test(header)).length;
    if (score > bestScore) {
      bestScore = score;
      headerIndex = index;
    }
  });

  const headers = (grid[headerIndex] ?? []).map(headerKey);
  const latitudeColumn = findColumn(headers, /\b(?:lat|latitude)\b|широт/);
  const longitudeColumn = findColumn(headers, /\b(?:lon|lng|longitude)\b|довгот/);
  const pairColumn = findColumn(headers, /координат|gps|геоточ|geo point|широт.*довгот|lat.*lon/);
  const nameColumn = findColumn(headers, /біотоп|name|обєкт|точка|^назва$/);
  const habitatColumn = findColumn(headers, /тип.*(?:біотоп|середов)|habitat|угід|біотоп/, [nameColumn]);
  const settlementColumn = findColumn(headers, /населен.*пункт|settlement|^н п$|^нп$/);
  const communityColumn = findColumn(
    headers,
    /\b(?:отг|тг)\b|територіальн.*громад|community|громад/,
    [settlementColumn],
  );
  const localityColumn = findColumn(headers, /локац|місц.*(?:розташ|знаходж|відбор)|адрес|address|local/, [settlementColumn, communityColumn]);
  const dateColumn = findColumn(headers, /дата|date|термін/);
  const notesColumn = findColumn(headers, /приміт|опис|comment|note|характерист/);

  const output: BiotopeRecord[] = [];
  for (let rowIndex = headerIndex + 1; rowIndex < grid.length; rowIndex += 1) {
    const row = grid[rowIndex] ?? [];
    const values = row.map(textCell);
    if (!values.some(Boolean)) continue;
    const fallbackName = values.find((value, index) =>
      value && index !== latitudeColumn && index !== longitudeColumn && index !== pairColumn
      && index !== settlementColumn && index !== communityColumn
    ) ?? "";
    const name = (nameColumn >= 0 ? values[nameColumn] : "") || fallbackName || `Біотоп № ${rowIndex - headerIndex}`;

    let first: number | null = null;
    let second: number | null = null;
    if (latitudeColumn >= 0 && longitudeColumn >= 0 && latitudeColumn !== longitudeColumn) {
      first = coordinateValue(row[latitudeColumn]);
      second = coordinateValue(row[longitudeColumn]);
    } else if (pairColumn >= 0) {
      [first, second] = coordinatePair(row[pairColumn]);
    }
    const [latitude, longitude] = normalizeCoordinates(first, second);
    const settlement = settlementColumn >= 0 ? values[settlementColumn] || null : null;
    const locality = (localityColumn >= 0 ? values[localityColumn] : "") || settlement;

    output.push({
      id: String(rowIndex + 1),
      name,
      habitat: habitatColumn >= 0 ? values[habitatColumn] || null : null,
      locality: locality || null,
      settlement,
      community: communityColumn >= 0 ? values[communityColumn] || null : null,
      date: dateColumn >= 0 ? values[dateColumn] || null : null,
      notes: notesColumn >= 0 ? values[notesColumn] || null : null,
      latitude,
      longitude,
    });
  }
  return output;
}
