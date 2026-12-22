/**
 * Towns and cities, from the bundled GeoNames gazetteer, generalised to their region, then their
 * country: "Ann Arbor" becomes "Michigan", then "the United States".
 *
 * A capitalised name counts as a place only where the text says it is one: after "in", "from",
 * "near", "to" and the like, or before ", <its region or country>". A name that is also an
 * ordinary word ("Mobile", "Reading") needs a stronger cue ("live in", "from", "moved to") unless
 * the place is a large city. Where a name is shared, the place named by the region after it wins,
 * else the largest.
 */
import { PLACE_LINES } from "../data/word-lists.ts";
import { US_STATE_CODES } from "./detect-identifiers.ts";
import {
  sentenceAround,
  type TextRange,
  textJustAfter,
  textJustBefore,
  type WordToken,
  wordTokensOf,
} from "./text-tools.ts";
import type { DetectedSpan } from "./types.ts";

/** One place of the gazetteer. */
interface Place {
  readonly name: string;
  readonly region: string;
  readonly country: string;
  /** The population as a step from 0 to 35, each about 1.6 times the last. */
  readonly size: number;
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
  /(?:\b(?:in|from|near|to|around|outside|outside of|at|visiting|nearby|between|vivo en|vivo a|wohne in|aus|abito a|moro em)\s+|\bhabite à\s+|\b(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Way|Boulevard|Blvd|Court|Ct|Place|Close|Crescent)\.?,\s*)$/i;

/** Stronger cues, which a name that is also an ordinary word needs. */
const STRONG_PLACE_CUE =
  /(?:\b(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Way|Boulevard|Blvd|Court|Ct|Place|Close|Crescent)\.?,\s*|\b(?:live in|living in|lives in|lived in|based in|born in|raised in|grew up in|moved to|moving to|relocating to|from|near|outside of|outside)\s+)$/i;

/** Cues for one's own home, which count even before a name written in lower case. */
const HOME_CUE =
  /\b(?:live in|living in|lives in|based in|born in|raised in|grew up in|moved to|moving to|relocating to|vivo en|vivo a|abito a|moro em|wohne in|habite à)\s+$/i;

/** Cues before a town in lower case that has its region after it: "in columbus ohio". */
const LOWER_CASE_CUE = /(?:\b(?:in|from|near|to|vivo en|vivo a|abito a|moro em)|\bhabite à)\s+$/i;

/** "our flat in leeds", "a lawyer near des moines": somebody's own place, or a search for one. */
const LOCAL_THING_CUE =
  /\b(?:flat|apartment|apt|house|home|condo|studio|room|place|landlord|landlady|lawyer|attorney|dentist|doctor|gp|therapist|vet|plumber|electrician|job|jobs|office|shop|store|school|schools|daycare|nursery|hospital|clinic|church|gym|rent|rents|teacher|nurse|student|engineer)\s+(?:in|near|around)\s+$/i;

/** Self-disclosure just before a place: it is about the writer, even inside a question. */
const OWN_HOME_CUE =
  /\b(?:I|we)(?:['’]m| am|['’]re| are)?\s+(?:currently |now |both )?(?:live in|living in|based in|from|born in|was born in|grew up in|moved to)\s+$/i;

/** Words after a name that make it the name of a building, a street or a paper, not of a town. */
const LANDMARK_AFTER =
  /^ (?:Children['’]?s|Station|Airport|Street|Road|Avenue|Lane|Square|Bridge|Tower|Park|Post|Times|Hotel|Museum|Theatre|Theater|Stadium|Cathedral|Palace|Accord|Agreement|Protocol|Convention|Treaty)\b/;

/** Words of travel, which make the places in a sentence what it is about. */
const TRAVEL_WORDS =
  /\b(?:flights?|fl(?:y|ying|ew)|trips?|travel(?:l?ing)?|visit(?:ing)?|itinerary|hotels?|holiday|vacation|weather|tours?|trains?|layover)\b/i;

/** From this size (about half a million people), a city's name counts after any place cue. */
const LARGE_CITY_SIZE = 27;

/** From this size (about 400,000), a first name is read as the city's unless cued. */
const NOTED_CITY_SIZE = 26;

/** From this size (about fifteen thousand), a town counts though written in lower case. */
const TOWN_SIZE = 20;

/** The shortest name that counts in lower case: "vivo en un" is no town. */
const SHORTEST_LOWER_CASE_TOWN = 4;

/**
 * Towns whose names are words, but which with a capital after "in" or "near" are the town: "in
 * Boulder", "near Bath". Words that are written with a capital for other reasons ("in Spring", "in
 * Mission", "in Mobile") are left out and need a stronger cue.
 */
const TOWNS_THOUGH_WORDS: ReadonlySet<string> = new Set(
  `cairns hawthorn auburn hove flint paisley slough rugby oxford wellington derby bury bath cork
  limerick nice gent valence angers split perm muscat tangier troy woodlands savannah canton concord
  newton davenport buffalo providence corona mesquite garland warren chandler flagstaff phoenix
  pueblo boulder sparks billings butte bend anchorage riverside wheeling sterling emporia hays
  maidenhead bologna neath bray homestead grapevine reading mesa lancing barking linden portage
  revere dyer stow surrey ascot shoreline natal antelope buckeye hermitage lisle worms borne
  bournemouth westerly`.split(/\s+/),
);

/** Where "in Reading" is the school subject. */
const SCHOOL_SUBJECTS =
  /\b(?:grades?|scores?|tests?|SAT|math|maths|writing|spelling|curriculum|lessons?|literacy|skills)\b/i;

/** Whether a name that is a word is the town after a plain "in", as it is written. */
function isTheTown(text: string, name: string, endIndex: number): boolean {
  if (!TOWNS_THOUGH_WORDS.has(name.toLowerCase())) return false;
  if (name === "Reading" && SCHOOL_SUBJECTS.test(text)) return false;
  return !/^[ -]\p{Lu}/u.test(textJustAfter(text, endIndex, 2));
}

/** The gazetteer unpacked: numbers in flat arrays, and which places carry each name. */
interface Gazetteer {
  /** Lower-case name to the place's number, or numbers where a name is shared. */
  readonly numbersByName: ReadonlyMap<string, number | readonly number[]>;
  readonly regionNumbers: Uint16Array;
  readonly sizes: Uint8Array;
  readonly ordinaryWords: Uint8Array;
  readonly regions: ReadonlyArray<{ readonly name: string; readonly country: string }>;
  /** The longest name in words, so a search stops there. */
  readonly longestNameWordCount: number;
}

/** The gazetteer, built on first use. */
let builtGazetteer: Gazetteer | null = null;

/** Unpack the bundled lines (`tools/encode-places.ts` packs them). */
function gazetteer(): Gazetteer {
  if (builtGazetteer) {
    return builtGazetteer;
  }
  const numbersByName = new Map<string, number | number[]>();
  const regions: Array<{ name: string; country: string }> = [];
  const regionNumbers: number[] = [];
  const sizes: number[] = [];
  const ordinaryWords: number[] = [];
  let longestNameWordCount = 1;
  for (const line of PLACE_LINES.split("\n")) {
    const [country = "", region = "", encodedPlaces = ""] = line.split("\t");
    regions.push({ name: region, country });
    for (const encoded of encodedPlaces.split("|")) {
      const isOrdinaryWord = encoded.endsWith("*");
      const sizeIndex = encoded.length - (isOrdinaryWord ? 2 : 1);
      const key = encoded.slice(0, sizeIndex).toLowerCase();
      const placeNumber = sizes.length;
      regionNumbers.push(regions.length - 1);
      sizes.push(Number.parseInt(encoded.charAt(sizeIndex), 36));
      ordinaryWords.push(isOrdinaryWord ? 1 : 0);
      const known = numbersByName.get(key);
      numbersByName.set(key, known === undefined ? placeNumber : [known, placeNumber].flat());
      longestNameWordCount = Math.max(longestNameWordCount, key.split(" ").length);
    }
  }
  builtGazetteer = {
    numbersByName,
    regions,
    regionNumbers: Uint16Array.from(regionNumbers),
    sizes: Uint8Array.from(sizes),
    ordinaryWords: Uint8Array.from(ordinaryWords),
    longestNameWordCount,
  };
  return builtGazetteer;
}

/** Lower-case names without their accents, to the name as the gazetteer has it, built on first use. */
let builtAccentedNames: ReadonlyMap<string, string> | null = null;

/** The shortest accented name also read without its accents: "Göd" is not what "God" means. */
const SHORTEST_NAME_WITHOUT_ACCENTS = 5;

/** Letters that a plain keyboard writes as another, and that no accent can be taken off. */
const PLAIN_LETTERS: Readonly<Record<string, string>> = { ł: "l", ø: "o", đ: "d", ı: "i", æ: "ae" };

/** Names people type without their accents: "gdansk" for "gdańsk". */
function accentedNames(): ReadonlyMap<string, string> {
  if (!builtAccentedNames) {
    const names = new Map<string, string>();
    for (const name of gazetteer().numbersByName.keys()) {
      if (/^[\u0020-\u007e]*$/.test(name) || name.length < SHORTEST_NAME_WITHOUT_ACCENTS) continue;
      const plain = name
        .replace(/[łøđıæ]/g, (letter) => PLAIN_LETTERS[letter] ?? letter)
        .normalize("NFD")
        .replace(/\p{M}/gu, "");
      if (!names.has(plain)) names.set(plain, name);
    }
    builtAccentedNames = names;
  }
  return builtAccentedNames;
}

/** Large cities by the name their own people write, where the gazetteer has only the English one. */
const LOCAL_NAMES: Readonly<Record<string, string>> = {
  münchen: "munich",
  cologne: "köln",
  wien: "vienna",
  roma: "rome",
  milano: "milan",
  firenze: "florence",
  napoli: "naples",
  torino: "turin",
  venezia: "venice",
  praha: "prague",
  lisboa: "lisbon",
  genève: "geneva",
  bruxelles: "brussels",
  warszawa: "warsaw",
  københavn: "copenhagen",
  göteborg: "gothenburg",
};

/** The months that are also towns: "from March" is a time. */
const MONTHS = /^(?:march|may|april|august|june|july)$/;

/** States, provinces and home nations whose name alone says no more than a region: "Ontario". */
const WIDE_REGIONS: ReadonlySet<string> = new Set([
  ...Object.values(US_STATE_CODES).map((state) => state.toLowerCase()),
  ..."ontario|alberta|manitoba|saskatchewan|nova scotia|new brunswick|newfoundland".split("|"),
  ..."victoria|queensland|tasmania|england|scotland|wales|northern ireland".split("|"),
]);

/**
 * Whether a name alone is a state's or a country's, though a town far away shares it: "Arizona" is
 * no village in Honduras. A city as large as New York is the city.
 */
function isAStateOrCountry(name: string, largest: Place | undefined): boolean {
  if ((largest?.size ?? 0) >= LARGE_CITY_SIZE) return false;
  return WIDE_REGIONS.has(name.toLowerCase()) || countryNames().has(name.toLowerCase());
}

/** Every place of a name, the largest first; none when the gazetteer has no such name. */
function placesNamed(name: string): Place[] {
  const { numbersByName, regions, regionNumbers, sizes, ordinaryWords } = gazetteer();
  const written = name.toLowerCase();
  if (MONTHS.test(written)) return [];
  const numbers =
    numbersByName.get(written) ??
    numbersByName.get(LOCAL_NAMES[written] ?? "") ??
    numbersByName.get(accentedNames().get(written) ?? "");
  if (numbers === undefined) return [];
  return [numbers]
    .flat()
    .map((placeNumber) => {
      const region = regions[regionNumbers[placeNumber] ?? 0];
      return {
        name,
        region: region?.name ?? "",
        country: region?.country ?? "",
        size: sizes[placeNumber] ?? 0,
        isOrdinaryWord: ordinaryWords[placeNumber] === 1,
      };
    })
    .sort((first, second) => second.size - first.size);
}

/** Whether a word is the name of a well-known city, as many first names are ("Charlotte"). */
export function isNotedCity(name: string): boolean {
  return (placesNamed(name)[0]?.size ?? 0) >= NOTED_CITY_SIZE;
}

/** Whether a name of several words is a town's and nothing else's: "Ann Arbor". */
export function isTownOfSeveralWords(name: string): boolean {
  return name.includes(" ") && (placesNamed(name)[0]?.size ?? 0) >= TOWN_SIZE;
}

/**
 * Whether the place at a stretch of text is what the text asks about (a trip, the weather), or, on
 * the contrary, the writer's own home, which is never kept for the question.
 */
export function placeRoleAt(text: string, span: TextRange): "own-home" | "subject" | "plain" {
  if (OWN_HOME_CUE.test(textJustBefore(text, span.startIndex, 40))) return "own-home";
  const { start, end } = sentenceAround(text, span.startIndex);
  return TRAVEL_WORDS.test(text.slice(start, end)) ? "subject" : "plain";
}

/** A country as it reads after "in". */
export function countryDisplayName(country: string): string {
  return COUNTRY_DISPLAY_NAMES[country] ?? country;
}

/** Every region and country name, lower case, built on first use. */
let builtRegionAndCountryNames: ReadonlySet<string> | null = null;

/** Every country's name, lower case, built on first use. */
let builtCountryNames: ReadonlySet<string> | null = null;

/** Every country's name, lower case. */
function countryNames(): ReadonlySet<string> {
  builtCountryNames ??= new Set(
    gazetteer().regions.map(({ country }) =>
      countryDisplayName(country).replace(/^the /, "").toLowerCase(),
    ),
  );
  return builtCountryNames;
}

/** Every region and country name, lower case, so the name detector can leave them alone. */
export function regionAndCountryNames(): ReadonlySet<string> {
  if (!builtRegionAndCountryNames) {
    const names = new Set<string>(Object.values(US_STATE_CODES).map((name) => name.toLowerCase()));
    for (const region of gazetteer().regions) {
      names.add(region.name.toLowerCase());
      names.add(countryDisplayName(region.country).replace(/^the /, "").toLowerCase());
    }
    builtRegionAndCountryNames = names;
  }
  return builtRegionAndCountryNames;
}

/** Whether a word may join a place's name inside it ("Stratford upon Avon", "Rio de Janeiro"). */
function isNameJoiner(token: WordToken): boolean {
  return /^(?:de|da|do|del|la|le|les|los|las|upon|on|am|sur|of|the|y|el)$/.test(token.text);
}

/** "columbus ohio", "leeds, england": the region after a town typed in haste. */
function regionInLowerCaseAfter(
  after: string,
  candidates: readonly Place[],
): { length: number; place: Place } | null {
  for (const place of candidates) {
    for (const region of [place.region, countryDisplayName(place.country)]) {
      const written = new RegExp(`^,?\\s+${region.replace(/^the /, "")}\\b`, "i").exec(after);
      if (written && region !== "") return { length: written[0].length, place };
    }
  }
  return null;
}

/** The words after a place that name its region or country, and the place they point to. */
function regionAfter(
  text: string,
  endIndex: number,
  candidates: readonly Place[],
  isLowerCase = false,
): { length: number; place: Place } | null {
  const after = textJustAfter(text, endIndex, 60);
  if (isLowerCase) return regionInLowerCaseAfter(after, candidates);
  const commaAndWords = /^,\s*((?:[A-Z]\.){2,}|[A-Z][\p{L}'’-]*(?:\s+[A-Z][\p{L}'’-]*)*)/u.exec(
    after,
  );
  if (!commaAndWords) {
    const stateCode = /^\s([A-Z]{2})\b/.exec(after);
    const stateNamed = US_STATE_CODES[stateCode?.[1] ?? ""];
    const place = candidates.find(
      (candidate) => candidate.country === "United States" && candidate.region === stateNamed,
    );
    if (stateCode && place) return { length: stateCode[0].length, place };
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

/** A region's name as a sentence takes it: "State of Berlin" is Berlin. */
function regionDisplayName(region: string): string {
  return region.replace(/^(?:State|Province|Region) of /, "").replace(/-Capital$/, "");
}

/** The ladder for a place: as written, its region (or country), its country. */
function placeLadder(written: string, place: Place): string[] {
  const country = countryDisplayName(place.country);
  const region = regionDisplayName(place.region);
  const regionSaysTheTown = region.toLowerCase().includes(place.name.toLowerCase());
  return region === "" || regionSaysTheTown || region === country
    ? [written, country]
    : [written, region, country];
}

/** A run of words that the gazetteer has as a place, and the places it may be. */
interface NamedRun {
  readonly wordCount: number;
  readonly candidates: readonly Place[];
  readonly endIndex: number;
}

/** The longest run of words from a token on that is a place's name. */
function longestNamedRun(
  text: string,
  tokens: readonly WordToken[],
  position: number,
  isLowerCaseAllowed: boolean,
): NamedRun | null {
  const firstToken = tokens[position];
  if (!firstToken) return null;
  const mostWords = Math.min(gazetteer().longestNameWordCount, tokens.length - position);
  for (let wordCount = mostWords; wordCount >= 1; wordCount -= 1) {
    const lastToken = tokens[position + wordCount - 1];
    if (!lastToken || (!lastToken.isCapitalised && !isLowerCaseAllowed)) continue;
    const written = text.slice(firstToken.startIndex, lastToken.endIndex);
    if (written.includes("\n") || written.split(/\s+/).length !== wordCount) continue;
    const inner = tokens.slice(position + 1, position + wordCount - 1);
    if (
      !isLowerCaseAllowed &&
      inner.some((token) => !token.isCapitalised && !isNameJoiner(token))
    ) {
      continue;
    }
    const candidates = placesNamed(written);
    if (candidates.length > 0) return { wordCount, candidates, endIndex: lastToken.endIndex };
  }
  return null;
}

/**
 * Whether the text says that a town in lower case is somebody's: a home ("i live in boulder,") or
 * something local ("our flat in leeds"). A plain "in" leads as often to what the text asks about.
 */
function isCuedInLowerCase(
  text: string,
  written: string,
  startIndex: number,
  endIndex: number,
  { isAlwaysAWord, size }: { isAlwaysAWord: boolean; size: number },
): boolean {
  if (size < TOWN_SIZE || written.length < SHORTEST_LOWER_CASE_TOWN) return false;
  const before = textJustBefore(text, startIndex, 40);
  if (isAlwaysAWord) {
    const endsTheClause = /^\s*(?:[.,;!?)\n]|$|(?:and|but|with|so|for)\b)/.test(
      textJustAfter(text, endIndex, 8),
    );
    return HOME_CUE.test(before) && endsTheClause && TOWNS_THOUGH_WORDS.has(written);
  }
  return HOME_CUE.test(before) || LOCAL_THING_CUE.test(before);
}

/** Find the towns and cities in a text. */
export function detectPlaces(text: string): DetectedSpan[] {
  const tokens = wordTokensOf(text);
  const spans: DetectedSpan[] = [];
  let tokenPosition = 0;
  while (tokenPosition < tokens.length) {
    const firstToken = tokens[tokenPosition];
    if (!firstToken) break;
    const before = textJustBefore(text, firstToken.startIndex, 24);
    const isLowerCaseAllowed = !firstToken.isCapitalised && LOWER_CASE_CUE.test(before);
    const matched =
      firstToken.isCapitalised || isLowerCaseAllowed
        ? longestNamedRun(text, tokens, tokenPosition, isLowerCaseAllowed)
        : null;
    if (!matched) {
      tokenPosition += 1;
      continue;
    }
    const regionNamed = regionAfter(text, matched.endIndex, matched.candidates, isLowerCaseAllowed);
    const place = regionNamed?.place ?? matched.candidates[0];
    if (
      regionNamed === null &&
      isAStateOrCountry(text.slice(firstToken.startIndex, matched.endIndex), matched.candidates[0])
    ) {
      tokenPosition += matched.wordCount;
      continue;
    }
    const isAlwaysAWord = matched.candidates.every((candidate) => candidate.isOrdinaryWord);
    const size = place?.size ?? 0;
    const written = text.slice(firstToken.startIndex, matched.endIndex);
    const isCued = isLowerCaseAllowed
      ? isCuedInLowerCase(text, written, firstToken.startIndex, matched.endIndex, {
          isAlwaysAWord,
          size,
        })
      : (isAlwaysAWord && size < LARGE_CITY_SIZE && !isTheTown(text, written, matched.endIndex)
          ? STRONG_PLACE_CUE
          : PLACE_CUE
        ).test(before);
    const isInAList = /,\s*$/.test(before) && isTownOfSeveralWords(written);
    const isLandmark = LANDMARK_AFTER.test(textJustAfter(text, matched.endIndex, 16));
    if (place && !isLandmark && (regionNamed !== null || isCued || isInAList)) {
      const endIndex = matched.endIndex + (regionNamed?.length ?? 0);
      spans.push({
        startIndex: firstToken.startIndex,
        endIndex,
        category: "place",
        kind: "generalised",
        ladder: placeLadder(text.slice(firstToken.startIndex, endIndex), place),
      });
    }
    tokenPosition += matched.wordCount;
  }
  return spans;
}
