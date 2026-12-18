/**
 * Towns and cities, from the bundled GeoNames gazetteer, generalised to their region, then their
 * country: "Ann Arbor" becomes "Michigan", then "the United States".
 *
 * A capitalised name counts as a place only where the text says it is one: after "in", "from",
 * "near", "to" and the like, or before ", <its region or country>". A name that is also an
 * ordinary word ("Mobile", "Reading") needs a stronger cue ("live in", "from", "moved to") unless
 * the place is a large city. Where a name is shared, the place named by the region after it wins,
 * else the most populous.
 */
import { COUNTRY_NAMES, PLACE_LINES, REGION_NAMES } from "../data/places.ts";
import { US_STATE_CODES } from "./detect-identifiers.ts";
import { textJustAfter, textJustBefore, type WordToken, wordTokensOf } from "./text-tools.ts";
import type { DetectedSpan } from "./types.ts";

/** One place of the gazetteer. */
interface Place {
  readonly name: string;
  readonly region: string;
  readonly country: string;
  readonly population: number;
  readonly isOrdinaryWord: boolean;
}

/** How countries are written after "in": the gazetteer's formal names made plain. */
const COUNTRY_DISPLAY_NAMES: Readonly<Record<string, string>> = {
  "United States": "the United States",
  "United Kingdom": "the United Kingdom",
  Netherlands: "the Netherlands",
  Philippines: "the Philippines",
  "Czech Republic": "the Czech Republic",
  "Dominican Republic": "the Dominican Republic",
  "Central African Republic": "the Central African Republic",
  "United Arab Emirates": "the United Arab Emirates",
  Bahamas: "the Bahamas",
  Gambia: "the Gambia",
  Maldives: "the Maldives",
  "Bolivia, Plurinational State of": "Bolivia",
  "Congo, The Democratic Republic of the": "the Democratic Republic of the Congo",
  "Micronesia, Federated States of": "Micronesia",
  "Iran, Islamic Republic of": "Iran",
  "Korea, Democratic People's Republic of": "North Korea",
  "Korea, Republic of": "South Korea",
  "Lao People's Democratic Republic": "Laos",
  "Moldova, Republic of": "Moldova",
  "Palestine, State of": "Palestine",
  "Syrian Arab Republic": "Syria",
  "Taiwan, Province of China": "Taiwan",
  "Tanzania, United Republic of": "Tanzania",
  "Venezuela, Bolivarian Republic of": "Venezuela",
  "Virgin Islands, British": "the British Virgin Islands",
  "Virgin Islands, U.S.": "the US Virgin Islands",
  "Russian Federation": "Russia",
  "Viet Nam": "Vietnam",
};

/** Words just before a name that say it is a place. */
const PLACE_CUE =
  /(?:\b(?:in|from|near|to|around|outside|outside of|at|visiting|nearby|between)\s+|\b(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Way|Boulevard|Blvd|Court|Ct|Place|Close|Crescent)\.?,\s*)$/i;

/** Stronger cues, which a name that is also an ordinary word needs. */
const STRONG_PLACE_CUE =
  /(?:\b(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Way|Boulevard|Blvd|Court|Ct|Place|Close|Crescent)\.?,\s*|\b(?:live in|living in|lives in|lived in|based in|born in|raised in|grew up in|moved to|moving to|relocating to|from|near|outside of|outside)\s+)$/i;

/** Above this population, a city's name counts after any place cue, even if it is a word. */
const LARGE_CITY_POPULATION = 500_000;

/** The longest place name in words, so the search stops there. */
let longestNameWordCount = 1;

/** The gazetteer by lower-case name, built on first use. */
let placesByName: Map<string, Place[]> | null = null;

/** Build the gazetteer index from the bundled lines. */
function gazetteer(): Map<string, Place[]> {
  if (placesByName) {
    return placesByName;
  }
  const index = new Map<string, Place[]>();
  for (const line of PLACE_LINES.split("\n")) {
    const [name, regionIndex, countryIndex, population, ordinaryWordFlag] = line.split("\t");
    if (!name) {
      continue;
    }
    const place: Place = {
      name,
      region: REGION_NAMES[Number(regionIndex)] ?? "",
      country: COUNTRY_NAMES[Number(countryIndex)] ?? "",
      population: Number(population),
      isOrdinaryWord: ordinaryWordFlag === "1",
    };
    const key = name.toLowerCase();
    const list = index.get(key) ?? [];
    list.push(place);
    index.set(key, list);
    longestNameWordCount = Math.max(longestNameWordCount, name.split(" ").length);
  }
  placesByName = index;
  return index;
}

/** A country as it reads after "in". */
export function countryDisplayName(country: string): string {
  return COUNTRY_DISPLAY_NAMES[country] ?? country;
}

/** Every region and country name, lower case, so the name detector can leave them alone. */
export function regionAndCountryNames(): ReadonlySet<string> {
  return new Set([
    ...REGION_NAMES.map((name) => name.toLowerCase()),
    ...COUNTRY_NAMES.map((name) => countryDisplayName(name).replace(/^the /, "").toLowerCase()),
    ...Object.values(US_STATE_CODES).map((name) => name.toLowerCase()),
  ]);
}

/** Whether a word may join a place's name inside it ("Stratford upon Avon", "Rio de Janeiro"). */
function isNameJoiner(token: WordToken): boolean {
  return /^(?:de|da|do|del|la|le|les|los|las|upon|on|am|sur|of|the|y|el)$/.test(token.text);
}

/** The words after a place that name its region or country, and the place they point to. */
function regionAfter(
  text: string,
  endIndex: number,
  candidates: readonly Place[],
): { length: number; place: Place } | null {
  const after = textJustAfter(text, endIndex, 60);
  const commaAndWords = /^,\s*((?:[A-Z]\.){2,}|[A-Z][\p{L}'’-]*(?:\s+[A-Z][\p{L}'’-]*)*)/u.exec(
    after,
  );
  if (!commaAndWords) {
    return null;
  }
  const named = (commaAndWords[1] ?? "").trim();
  const namedLower = named.toLowerCase();
  const stateName = US_STATE_CODES[named.replace(/\./g, "")]?.toLowerCase();
  const fits = candidates.find(
    (place) =>
      place.region.toLowerCase() === namedLower ||
      place.country.toLowerCase() === namedLower ||
      countryDisplayName(place.country).replace(/^the /, "").toLowerCase() === namedLower ||
      (namedLower === "uk" && place.country === "United Kingdom") ||
      ((namedLower === "usa" || namedLower === "us" || namedLower === "u.s.") &&
        place.country === "United States") ||
      (stateName !== undefined &&
        place.country === "United States" &&
        place.region.toLowerCase() === stateName),
  );
  if (!fits) {
    return null;
  }
  return { length: commaAndWords[0].length, place: fits };
}

/** The ladder for a place: as written, its region (or country), its country. */
function placeLadder(written: string, place: Place): string[] {
  const country = countryDisplayName(place.country);
  const regionIsTheSamePlace =
    place.region === "" || place.region.toLowerCase() === place.name.toLowerCase();
  return regionIsTheSamePlace ? [written, country] : [written, place.region, country];
}

/** Find the towns and cities in a text. */
export function detectPlaces(text: string): DetectedSpan[] {
  const index = gazetteer();
  const tokens = wordTokensOf(text);
  const spans: DetectedSpan[] = [];
  let tokenPosition = 0;
  while (tokenPosition < tokens.length) {
    const firstToken = tokens[tokenPosition];
    if (!firstToken?.isCapitalised) {
      tokenPosition += 1;
      continue;
    }
    let matched: { wordCount: number; candidates: Place[]; endIndex: number } | null = null;
    for (
      let wordCount = Math.min(longestNameWordCount, tokens.length - tokenPosition);
      wordCount >= 1;
      wordCount -= 1
    ) {
      const lastToken = tokens[tokenPosition + wordCount - 1];
      if (!lastToken?.isCapitalised) {
        continue;
      }
      const words = tokens.slice(tokenPosition, tokenPosition + wordCount);
      const inner = words.slice(1, -1);
      if (inner.some((token) => !token.isCapitalised && !isNameJoiner(token))) {
        continue;
      }
      const written = text.slice(firstToken.startIndex, lastToken.endIndex);
      if (/[\n]/.test(written) || written.split(/\s+/).length !== wordCount) {
        continue;
      }
      const candidates = index.get(written.toLowerCase());
      if (candidates) {
        matched = { wordCount, candidates, endIndex: lastToken.endIndex };
        break;
      }
    }
    if (!matched) {
      tokenPosition += 1;
      continue;
    }
    const before = textJustBefore(text, firstToken.startIndex, 24);
    const regionNamed = regionAfter(text, matched.endIndex, matched.candidates);
    const mostPopulous = [...matched.candidates].sort(
      (first, second) => second.population - first.population,
    )[0];
    const place = regionNamed?.place ?? mostPopulous;
    const hasCue = PLACE_CUE.test(before);
    const hasStrongCue = STRONG_PLACE_CUE.test(before);
    const needsStrongCue =
      matched.candidates.every((candidate) => candidate.isOrdinaryWord) &&
      (place?.population ?? 0) < LARGE_CITY_POPULATION;
    const counts = regionNamed !== null || (needsStrongCue ? hasStrongCue : hasCue);
    if (place && counts) {
      const endIndex = matched.endIndex + (regionNamed?.length ?? 0);
      const written = text.slice(firstToken.startIndex, endIndex);
      spans.push({
        startIndex: firstToken.startIndex,
        endIndex,
        category: "place",
        kind: "generalised",
        ladder: placeLadder(written, place),
      });
    }
    tokenPosition += matched.wordCount;
  }
  return spans;
}
