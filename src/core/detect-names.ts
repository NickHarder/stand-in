/**
 * People's names, swapped for stand-ins: "Sarah Lee" becomes "Jane Doe", a later "Sarah" becomes
 * "Jane", "Dr. Lee" becomes "Dr. Doe".
 *
 * A name is a first name from the bundled lists followed by a capitalised surname, a title before
 * a capitalised surname, or a first name alone. A first name that is also an ordinary word
 * ("Will", "May", "Grace"), a month, a place or a region counts alone only where the text says it
 * is a person: "my friend Grace", "named Will", "Hi May,".
 */
import { EXTRA_FIRST_NAME_ENTRIES } from "../data/extra-first-names.ts";
import { FIRST_NAME_ENTRIES } from "../data/first-names.ts";
import { regionAndCountryNames } from "./detect-places.ts";
import type { NameGender, StandInVault } from "./stand-ins.ts";
import { textJustAfter, textJustBefore, type WordToken, wordTokensOf } from "./text-tools.ts";
import type { DetectedSpan } from "./types.ts";

/** A first name's gender and whether it is also an ordinary word. */
interface FirstNameFacts {
  readonly gender: NameGender;
  readonly isOrdinaryWord: boolean;
}

/** The first names, built on first use. */
let firstNameIndex: Map<string, FirstNameFacts> | null = null;

/** Words that are never a name, whatever the lists hold. */
const NEVER_A_NAME = new Set([
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
  "Christmas",
  "Easter",
  "God",
  "Lord",
  "Jesus",
  "Allah",
  "English",
  "French",
  "Spanish",
  "German",
  "Chinese",
  "Japanese",
  "American",
  "British",
  "Indian",
  "Claude",
  "Gemini",
  "ChatGPT",
  "Copilot",
  "Perplexity",
  "Siri",
  "Alexa",
  "Cortana",
  "Jane",
  "John",
  "Doe",
  "Roe",
]);

/** Build the first-name index from the bundled lists. */
function firstNames(): Map<string, FirstNameFacts> {
  if (firstNameIndex) {
    return firstNameIndex;
  }
  const index = new Map<string, FirstNameFacts>();
  for (const entry of `${FIRST_NAME_ENTRIES} ${EXTRA_FIRST_NAME_ENTRIES}`.split(/\s+/)) {
    const [name, code] = entry.split(":");
    if (!name || !code) {
      continue;
    }
    const gender = (code.charAt(0) as NameGender) || "n";
    index.set(name, { gender, isOrdinaryWord: code.endsWith("*") });
  }
  firstNameIndex = index;
  return index;
}

/** Titles before a surname. */
const TITLE_PATTERN =
  /^(?:Mr|Mrs|Ms|Miss|Mx|Dr|Prof|Professor|Judge|Coach|Officer|Detective|Sgt|Capt|Rev|Father|Sister)\.?$/;

/** Words before a first name alone that say it is a person. */
const PERSON_CUE =
  /(?:(?:\b(?:my|our|his|her|their|your)|\b[\p{Lu}][\p{L}]+['’]s)\s+(?:wife|husband|partner|spouse|friend|best friend|son|daughter|kid|child|baby|boss|manager|coworker|co-worker|colleague|mom|mum|mother|dad|father|brother|sister|cousin|aunt|uncle|niece|nephew|grandma|grandpa|grandmother|grandfather|girlfriend|boyfriend|fianc[eé]e?|roommate|flatmate|neighbou?r|client|patient|student|teacher|tutor|therapist|doctor|landlord|ex)\s+|\b(?:named|called|name is|name's|I'm|I am|this is|Hi|Hey|Hello|Dear|Thanks|Thank you|Cheers|Regards|Best|Love|with|and|for|told|asked|met|cc)\s*,?\s+)$/iu;

/** Words after a first name alone that say it is a person. */
const PERSON_CUE_AFTER =
  /^(?:\s+(?:and I|and me|said|says|told|asked|wants|thinks|is my|was my|who|texted|emailed|called me)\b|,\s*$|\s*\n)/i;

/** Whether a token can be a surname: capitalised, not a title, a month or a stop word. */
function canBeSurname(token: WordToken | undefined): token is WordToken {
  return (
    token?.isCapitalised === true &&
    /^[\p{Lu}][\p{L}'’-]+$/u.test(token.text) &&
    !NEVER_A_NAME.has(token.text) &&
    !/^(?:I|A|The|And|But|Or|If|In|On|At|To|From|For|With|My|Our|University|College|School|Street|Road|Avenue|Inc|LLC|Ltd)$/.test(
      token.text,
    )
  );
}

/** Whether the text between two tokens is a single space (so they are one name). */
function joinedBySpace(text: string, first: WordToken, second: WordToken): boolean {
  return /^ $/.test(text.slice(first.endIndex, second.startIndex));
}

/**
 * Find people's names in a text, with stand-ins from the vault. Words inside spans other detectors
 * already claimed (a place, a school, an email) are passed over, so "Ann Arbor" uses up no stand-in.
 */
export function detectNames(
  text: string,
  vault: StandInVault,
  claimedSpans: readonly DetectedSpan[] = [],
): DetectedSpan[] {
  const isClaimed = (token: WordToken): boolean =>
    claimedSpans.some(
      (span) => token.startIndex < span.endIndex && span.startIndex < token.endIndex,
    );
  const isFreeSurname = (token: WordToken | undefined): token is WordToken =>
    canBeSurname(token) && !isClaimed(token);
  const index = firstNames();
  const placeNames = regionAndCountryNames();
  const tokens = wordTokensOf(text);
  const spans: DetectedSpan[] = [];
  const knownFirstNames = new Map<string, NameGender>();
  const knownSurnames = new Set<string>();

  /** Record a span that swaps a name. */
  const swap = (startIndex: number, endIndex: number, standIn: string): void => {
    spans.push({
      startIndex,
      endIndex,
      category: "name",
      kind: "swapped",
      ladder: [text.slice(startIndex, endIndex), standIn],
    });
  };

  let position = 0;
  while (position < tokens.length) {
    const token = tokens[position];
    if (!token?.isCapitalised || vault.isStandIn(token.text) || isClaimed(token)) {
      position += 1;
      continue;
    }
    const next = tokens[position + 1];
    const afterNext = tokens[position + 2];

    if (TITLE_PATTERN.test(token.text) && isFreeSurname(next) && joinedBySpace(text, token, next)) {
      const firstGiven =
        index.has(next.text) && isFreeSurname(afterNext) && joinedBySpace(text, next, afterNext);
      const surnameToken = firstGiven ? afterNext : next;
      if (surnameToken) {
        const gender: NameGender = /^(?:Mrs|Ms|Miss|Sister)\.?$/.test(token.text)
          ? "f"
          : /^(?:Mr|Father)\.?$/.test(token.text)
            ? "m"
            : "n";
        const person = vault.standInForPerson(
          firstGiven ? next.text : "",
          surnameToken.text,
          gender,
        );
        const standIn = firstGiven ? `${person.firstName} ${person.surname}` : person.surname;
        swap(next.startIndex, surnameToken.endIndex, standIn);
        knownSurnames.add(surnameToken.text);
        if (firstGiven) knownFirstNames.set(next.text, gender);
        position += firstGiven ? 3 : 2;
        continue;
      }
    }

    const facts = index.get(token.text);
    if (facts && !NEVER_A_NAME.has(token.text)) {
      const isPlaceWord = placeNames.has(token.text.toLowerCase());
      const before = textJustBefore(text, token.startIndex, 40);
      const after = textJustAfter(text, token.endIndex, 20);
      const isAloneOnItsLine = /^\s*$/.test(before) && /^\s*(?:\n|$)/.test(after);
      const hasPersonCue =
        PERSON_CUE.test(before) || PERSON_CUE_AFTER.test(after) || isAloneOnItsLine;
      const surnameFollows =
        isFreeSurname(next) &&
        joinedBySpace(text, token, next) &&
        !SURNAME_UNLIKELY.test(next.text);
      const ambiguous = facts.isOrdinaryWord || isPlaceWord;
      const acceptsWithSurname =
        surnameFollows && (!ambiguous || !token.opensSentence || hasPersonCue);
      if (acceptsWithSurname && next) {
        const middleInitial = /^[A-Z]\.?$/.test(afterNext?.text ?? "") ? afterNext : undefined;
        const surnameToken = next;
        const person = vault.standInForPerson(token.text, surnameToken.text, facts.gender);
        swap(token.startIndex, surnameToken.endIndex, `${person.firstName} ${person.surname}`);
        knownFirstNames.set(token.text, facts.gender);
        knownSurnames.add(surnameToken.text);
        position += middleInitial ? 3 : 2;
        continue;
      }
      const alreadyMet = knownFirstNames.has(token.text);
      const acceptsAlone = alreadyMet || (!ambiguous && !isPlaceWord) || hasPersonCue;
      if (acceptsAlone) {
        const person = vault.standInForPerson(token.text, "", facts.gender);
        swap(token.startIndex, token.endIndex, person.firstName);
        knownFirstNames.set(token.text, facts.gender);
        position += 1;
        continue;
      }
    }

    if (knownSurnames.has(token.text)) {
      const person = vault.standInForPerson("", token.text, "n");
      swap(token.startIndex, token.endIndex, person.surname);
    }
    position += 1;
  }
  return spans;
}

/** Capitalised words after a first name that are unlikely to be a surname. */
const SURNAME_UNLIKELY =
  /^(?:Is|Was|Has|Had|Will|Would|Can|Could|Should|Said|Says|Told|Asked|Thanks|Thank|Please|Hi|Hey|Okay|OK|Yes|No|Sorry|Lol)$/;
