/**
 * How the gazetteer is packed into `src/data/places.ts`: one line per region, its places after it,
 * so a region and its country are written once, not once for each of 34,000 places.
 */

/** One place before it is packed. */
export interface PlaceToEncode {
  readonly name: string;
  readonly region: string;
  readonly country: string;
  readonly population: number;
  /** Whether the name is also an ordinary English word ("Mobile", "Reading"). */
  readonly isOrdinaryWord: boolean;
}

/** The highest size a place can have: the last base-36 digit. */
const LARGEST_SIZE = 35;

/**
 * A population as one step of a scale, each step about 1.6 times the last; enough to pick the
 * larger of two places and to tell a city from a village. 0 is unknown.
 */
export function populationSize(population: number): number {
  return Math.min(LARGEST_SIZE, Math.round(1.4 * Math.log2(population + 1)));
}

/**
 * The packed text: a line per region, "country, tab, region, tab, places", the places parted by
 * "|", each its name, its size as one base-36 digit, and "*" when the name is an ordinary word.
 */
export function encodePlaces(places: readonly PlaceToEncode[]): string {
  const placesByRegion = new Map<string, string[]>();
  for (const place of places) {
    const key = `${place.country}\t${place.region}`;
    const encoded = `${place.name}${populationSize(place.population).toString(36)}${place.isOrdinaryWord ? "*" : ""}`;
    placesByRegion.set(key, [...(placesByRegion.get(key) ?? []), encoded]);
  }
  return [...placesByRegion].map(([key, encoded]) => `${key}\t${encoded.join("|")}`).join("\n");
}

/** The whole of `src/data/places.ts` for a list of places. */
export function placesFileText(banner: string, places: readonly PlaceToEncode[]): string {
  return [
    banner,
    "/**",
    " * The gazetteer: places from GeoNames (CC BY 4.0, via datasets/world-cities and all-the-cities).",
    " * One line per region: its country, its name and its places, tab-separated; the places parted by",
    ' * "|", each its name, its population as one base-36 step (`tools/encode-places.ts`), and "*" when',
    ' * the name is also an ordinary English word ("Mobile", "Reading").',
    " */",
    `export const PLACE_LINES: string = ${JSON.stringify(encodePlaces(places))};`,
    "",
  ].join("\n");
}
