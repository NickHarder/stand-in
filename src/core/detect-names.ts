/**
 * People's names, swapped for stand-ins: "Sarah Lee" becomes "Jane Doe", a later "Sarah" becomes
 * "Jane", "Dr. Lee" becomes "Dr. Doe".
 *
 * A name is a first name from the bundled lists followed by a capitalised surname, a title before
 * a capitalised surname, or a first name alone. A first name that is also an ordinary word
 * ("Will", "May", "Grace"), a month, a place or a region counts alone only where the text says it
 * is a person: "my friend Grace", "named Will", "Hi May,".
 */

import { COMMON_SURNAMES } from "../data/common-surnames.ts";
import {
  FAMOUS_BY_ONE_NAME,
  LAST_WORDS_OF_THINGS,
  MAKES_THAT_ARE_NAMES,
  NAMED_THINGS,
  TOOL_NAMES,
  WELL_KNOWN_NAMES,
} from "../data/well-known-names.ts";
import { lowerCaseNames, RELATION } from "./detect-lower-case-names.ts";
import { isNotedCity, isTownOfSeveralWords, regionAndCountryNames } from "./detect-places.ts";
import { firstNameFacts, inNameCase, isPlainFirstName } from "./first-names.ts";
import { isAWordAbroad, isNotEnglish, NEVER_A_NAME_ABROAD } from "./foreign-words.ts";
import type { NameGender, StandInVault } from "./stand-ins.ts";
import {
  TextMask,
  type TextRange,
  textJustAfter,
  textJustBefore,
  type WordToken,
  wordTokensOf,
} from "./text-tools.ts";
import type { DetectedSpan } from "./types.ts";

/** Words that are never a name, whatever the lists hold. */
const NEVER_A_NAME = new Set([
  "Ive",
  "Cos",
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
  "Santa",
  "Gemini",
  "ChatGPT",
  "Copilot",
  "Perplexity",
  "Siri",
  "Alexa",
  "Cortana",
  "Hi",
  "My",
  "North",
  "South",
  "East",
  "West",
  "Man",
  "Star",
  "Page",
  "Case",
]);

/** Titles before a surname. */
const TITLE_PATTERN =
  /^(?:Mr|Mrs|Ms|Miss|Mx|Dr|Prof|Professor|Reverend|Pastor|Rabbi|Imam|Principal|Judge|Coach|Officer|Detective|Sgt|Capt|Rev|Father|Sister)\.?$/;

/** "my wife", "Sarah's brother," just before a name: whoever it is, it is a person. */
const RELATION_CUE = new RegExp(
  `(?:\\b(?:my|our|his|her|their|your)|\\b\\p{L}+['’]s)\\s+(?:${RELATION}),?\\s+$`,
  "iu",
);

/** "my name is", "Name:": what follows is a name, whether the lists know it or not. */
const NAMING_CUE =
  /(?:\b(?:my|our|his|her|their)\s+[a-z-]+['’]s\s+(?:full |real |first |last )?name\s+is\s+|\b(?:me llamo|mi nombre es|ich heiße|mein Name ist|je m['’]appelle|mi chiamo|meu nome é|me chamo)\s+|\b(?:my|his|her|their)\s+(?:full |real |first |last |legal |maiden )?name(?:\s+is|['’]s)\s+|\bname['’]s\s+|^\s*(?:[-*•]\s*)?(?:full |first |last |legal |client |patient |employee |applicant )?(?:name|surname)\s*:\s*)$/i;

/** "Hey Priyanka," opens a letter or a chat message: a name, whether the lists know it or not. */
const GREETING_CUE = /(?:^|[\n"“:>])\s*(?:Hi|Hey|Hello|Dear)\s+$/;

/** Those a greeting names that are nobody in particular. */
const NOT_GREETED_BY_NAME =
  /^(?:All|Everyone|Everybody|Team|Folks|Guys|Friends?|There|Sir|Madam|Hiring|Customer|Customers|Colleagues?|Neighbou?rs?|Parents?|Students?|Members?|Recruiter|Support|Chat|Assistant|Bot|Both|Again|Diary|World|Kitty|Santa)$/i;

/** A message that asks for names to give: the names in it are words, not people. */
const CHOOSING_A_NAME =
  /\b(?:baby|boy|girl|dog|cat|puppy|kitten|pet|character)s?['’]? names?\b|\bnames? for (?:an?|my|our|the|his|her)\b/i;

/** "a novel by", "Dune by" where a message is about books, films or songs: an author, not a contact. */
const AUTHOR_CUE =
  /\p{Lu}[\p{L}\d'’:-]*\s+by\s+$|\b(?:book|novel|film|movie|song|poem|album|essay|play|painting)s?\s+by\s+$/u;
const WORK_OF_ART_WORDS =
  /\b(?:books?|novels?|films?|movies?|songs?|poems?|poets?|albums?|authors?|read|reading|playlists?|recommendations?|series|paintings?)\b/i;

/** Words before a first name alone that say it is a person: strong enough for any name. */
const PERSON_CUE =
  /\b(?:named|called|I['’]m|I am|this is|Hi|Hey|Hello|Dear|Thanks|Thank you|Cheers|Regards|Best|Love|told|asked|met|cc)\s*,?\s+$/i;

/** Words that lead to a person as often as to a thing: enough for a name that is only a word. */
const WEAK_PERSON_CUE = /\b(?:with|and|for)\s+$/i;

/** Words after a first name alone that say it is a person. */
const PERSON_CUE_AFTER =
  /^(?:\s+(?:and I|and me|said|says|told|asked|wants|thinks|is my|was my|who|texted|emailed|called|calls|phoned|lives|works|and my)\b|,\s*$|\s*\n)/i;

/**
 * Words after a name that make it the name of a thing: a law, a building, a paper, a programming
 * tool ("Newton's laws", "Victoria Station", "Kelly criterion", "Ruby on Rails").
 */
const THING_AFTER =
  /^(?:['’]s?)?\s+(?:laws?|theorem|theory|theories|principles?|paradox|equations?|criterion|method|algorithm|hypothesis|razor|disease|syndrome|constant|test|effect|distribution|series|inequality|transform|matrix|model|scale|number|on Rails|style|referencing|Day|Days|Station|Airport|Street|St|Road|Avenue|Lane|Square|Bridge|Tower|Park|Post|Times|Hotel|Museum|Theatre|Theater|Stadium|Cathedral|Palace|Prize|Award|Awards|Foundation|Hospital|Clinic|Church|University|College|School|Institute|County|City|Beach|Island|Islands|River|Lake|Valley|Mountains?|Hills?|Act|Bank|Center|Centre|Library|Festival|Bridge|Framework|API|SDK|Server|Studio)\b/;

/** Words just before a name that make it a saint's or a title's, not a person in the chat. */
const NOT_A_PERSON_BEFORE =
  /\b(?:St\.?|Saint|San|Santa|São|Hurricane|Mount|Mt\.?|Lake|Fort|Port|\d+(?:st|nd|rd|th))\s+$/;

/** Whether "Christian" is the faith: after an article or "am", or before what a church runs. */
function isTheFaith(token: WordToken, before: string, after: string): boolean {
  if (token.text !== "Christian") return false;
  return (
    /\b(?:an?|the|are|I['’]m|I am|as|devout|evangelical|practi[sc]ing|conservative|non-?|every|no)\s*(?:a )?$/i.test(
      before,
    ) ||
    /^\s+(?:schools?|church(?:es)?|faith|college|universit(?:y|ies)|music|values|beliefs?|bible|camp|community|family|families|counsell?ors?|rock|science|religion|tradition|theology|artists?|songs?|bands?|books?|holidays?|names?)\b/.test(
      after,
    )
  );
}

/** A sign-off line, under which a name stands. */
const SIGN_OFF_PATTERN =
  /(?:^|\n|[.!?]\s)[ \t]*(?:(?:best|kind|warm|many)\s+)?(?:regards|wishes|best|sincerely|yours(?: sincerely| faithfully| truly)?|thanks|thank you|many thanks|cheers|love)[,.!]?[ \t]*\n+[ \t]*$/i;

/** Small words inside a surname: "van der Berg", "de la Cruz", "bin Said". */
const SURNAME_PARTICLE =
  /^(?:de|del|della|di|da|dos|das|du|la|le|van|von|der|den|ter|bin|ibn|al|el)$/;

/** Capitalised words after a first name that are no surname. */
const NOT_A_SURNAME =
  /^(?:I|A|The|And|But|Or|If|In|On|At|To|From|For|With|My|Our|University|College|School|Street|Road|Avenue|Inc|LLC|Ltd|Jr|Sr|Is|Was|Has|Had|Will|Would|Can|Could|Should|Said|Says|Told|Asked|Thanks|Thank|Please|Hi|Hey|Okay|OK|Yes|No|Sorry|Lol|CEO|CTO|CFO|PhD|MD|Senior|Junior|Chief|Director|Manager|Engineer|Email|Phone|Tel|Age|Address|DOB|Award|Awards|Prize|Day|Station|Airport|Park|Post|Times|Hotel|Museum|Bridge|Tower|Festival|Foundation|Hospital|Clinic|Church|Institute|County|City|Beach|Island|Bank|Center|Centre|Library|Agreement|Accord|Act|Kitchen|He|She|They|We|You|It|This|That)$/;

/** Whether a token can be a surname: capitalised, not a title, a month or a stop word. */
function canBeSurname(token: WordToken | undefined): token is WordToken {
  return (
    token?.isCapitalised === true &&
    /^[\p{Lu}][\p{L}'’-]+$/u.test(token.text) &&
    !/^I['’]/.test(token.text) &&
    !NEVER_A_NAME.has(token.text) &&
    !NOT_A_SURNAME.test(token.text)
  );
}

/** Whether the words after a name are "and" and another first name: "Hank and Dolores". */
function isPairedWithAPerson(joiner: WordToken | undefined, other: WordToken | undefined): boolean {
  return joiner?.text === "and" && other?.isCapitalised === true && isPlainFirstName(other.text);
}

/** Whether the text between two tokens is a single space (so they are one name). */
function joinedBySpace(text: string, first: WordToken, second: WordToken): boolean {
  return text.slice(first.endIndex, second.startIndex) === " ";
}

/** Whether a name just found is a public figure's or a character's. */
export function isWellKnownName(text: string, span: TextRange): boolean {
  const written = text.slice(span.startIndex, span.endIndex).replace(/\s+/g, " ");
  const introducesTheWriter = /\b(?:I['’]m|I am|my name is|name:)\s+$/i.test(
    textJustBefore(text, span.startIndex, 16),
  );
  return !introducesTheWriter && WELL_KNOWN_NAMES.has(written);
}

/** The most words a well-known name has. */
const LONGEST_WELL_KNOWN_NAME = 4;

/** How many words from a token on are a well-known name, the longest one; 0 for none. */
function wellKnownWordCountAt(text: string, tokens: readonly WordToken[], start: number): number {
  const first = tokens[start];
  if (!first) return 0;
  for (let wordCount = LONGEST_WELL_KNOWN_NAME; wordCount > 1; wordCount -= 1) {
    const last = tokens[start + wordCount - 1];
    if (last && WELL_KNOWN_NAMES.has(text.slice(first.startIndex, last.endIndex))) return wordCount;
  }
  return 0;
}

/** How many words from a token on are a thing named after somebody: "Eggs Benedict"; 0 for none. */
function namedThingWordCountAt(text: string, tokens: readonly WordToken[], start: number): number {
  const first = tokens[start];
  const next = tokens[start + 1];
  if (!first || !next) return 0;
  for (const wordCount of [3, 2]) {
    const last = tokens[start + wordCount - 1];
    if (!last) continue;
    const written = text.slice(first.startIndex, last.endIndex).replace(/['’]s$/, "");
    const lastInTitleCase = written.replace(
      / (\p{Ll})(\p{L}*)$/u,
      (_, letter, rest) => ` ${letter.toUpperCase()}${rest}`,
    );
    if (NAMED_THINGS.has(written) || NAMED_THINGS.has(lastInTitleCase)) return wordCount;
  }
  const isAModel =
    MAKES_THAT_ARE_NAMES.has(first.text) && next.isCapitalised && joinedBySpace(text, first, next);
  return isAModel ? 2 : 0;
}

/** A name of several words: its first name, its surname, and how many words it takes. */
interface NameRun {
  readonly firstName: string;
  readonly surname: string;
  readonly wordCount: number;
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
  const claimed = new TextMask(text.length, claimedSpans);
  const isFreeSurname = (token: WordToken | undefined): token is WordToken =>
    canBeSurname(token) && !claimed.overlaps(token);
  const placeNames = regionAndCountryNames();
  const tokens = wordTokensOf(text);
  const spans: DetectedSpan[] = [];
  const knownFirstNames = new Set<string>();
  const knownSurnames = new Set<string>();

  const isAFirstName = (word: string): boolean => firstNameFacts(word) !== undefined;

  /** Record a span that swaps a name, in capitals where it was written in capitals. */
  const swap = (startIndex: number, endIndex: number, standIn: string): void => {
    const written = text.slice(startIndex, endIndex);
    const isInCapitals = written.length > 3 && written === written.toUpperCase();
    spans.push({
      startIndex,
      endIndex,
      category: "name",
      kind: "swapped",
      ladder: [written, isInCapitals ? standIn.toUpperCase() : standIn],
    });
  };

  /**
   * The rest of a name after its first word: initials and middle names, small words, a surname, and
   * a second surname where one of them is Spanish or Portuguese by its look.
   */
  const nameRunFrom = (start: number): NameRun | null => {
    const first = tokens[start];
    if (!first) return null;
    let last = start;
    let surname = "";
    for (let position = start + 1; position < tokens.length; position += 1) {
      const token = tokens[position];
      const previous = tokens[position - 1];
      if (!token || !previous || !joinedBySpace(text, previous, token)) break;
      const following = tokens[position + 1];
      const followingIsASurname = isFreeSurname(following) && joinedBySpace(text, token, following);
      if (surname === "" && /^[A-HJ-Z]\.?$/.test(token.text) && followingIsASurname) continue;
      const particleLeadsOn =
        SURNAME_PARTICLE.test(token.text) &&
        (followingIsASurname || SURNAME_PARTICLE.test(following?.text ?? ""));
      if (surname === "" && particleLeadsOn) continue;
      if (!isFreeSurname(token)) break;
      const isAMiddleName =
        surname === "" &&
        followingIsASurname &&
        isAFirstName(token.text) &&
        !isThingAfter(following);
      if (isAMiddleName) continue;
      const isASecondSurname = /[áéíóúñãç]|ez$/iu.test(`${surname}${token.text}`);
      if (surname !== "" && !isASecondSurname) break;
      surname = surname === "" ? token.text : `${surname} ${token.text}`;
      last = position;
      if (surname.includes(" ")) break;
    }
    return surname === "" ? null : { firstName: first.text, surname, wordCount: last - start + 1 };
  };

  /** Whether what follows a token makes the name before it a thing's. */
  function isThingAfter(token: WordToken): boolean {
    return THING_AFTER.test(textJustAfter(text, token.endIndex, 16));
  }

  /** Whether the words from a token on are a region or a country: "North Carolina". */
  const regionWordCountAt = (position: number): number => {
    for (const wordCount of [3, 2]) {
      const lastToken = tokens[position + wordCount - 1];
      const firstToken = tokens[position];
      if (!lastToken || !firstToken) continue;
      const written = text.slice(firstToken.startIndex, lastToken.endIndex).toLowerCase();
      if (placeNames.has(written) || isTownOfSeveralWords(written)) return wordCount;
    }
    return 0;
  };

  const isAbroad = isNotEnglish(text);
  const isChoosingAName = CHOOSING_A_NAME.test(text);
  let position = 0;
  while (position < tokens.length) {
    const token = tokens[position];
    if (!token?.isCapitalised || claimed.overlaps(token)) {
      position += 1;
      continue;
    }
    const next = tokens[position + 1];
    const isStandInAlready =
      vault.isStandIn(token.text) ||
      /^(?:Jane|John) (?:Doe|Roe)\b/.test(text.slice(token.startIndex, token.startIndex + 9));
    if (isStandInAlready) {
      const surnameIsReal =
        isFreeSurname(next) &&
        joinedBySpace(text, token, next) &&
        !vault.isStandIn(next.text) &&
        !/^(?:Doe|Roe)$/.test(next.text) &&
        isAFirstName(token.text);
      if (!surnameIsReal) {
        position += isFreeSurname(next) && /^(?:Doe|Roe)$/.test(next.text) ? 2 : 1;
        continue;
      }
    }
    const regionWordCount = regionWordCountAt(position);
    if (regionWordCount > 0) {
      position += regionWordCount;
      continue;
    }
    const namedThingWordCount = namedThingWordCountAt(text, tokens, position);
    const introduces = /\b(?:I['’]m|I am|name is|name:|named|called)\s+$/i;
    if (
      namedThingWordCount > 0 &&
      !introduces.test(textJustBefore(text, token.startIndex, 16)) &&
      !RELATION_CUE.test(textJustBefore(text, token.startIndex, 40))
    ) {
      position += namedThingWordCount;
      continue;
    }
    const wellKnownWordCount = wellKnownWordCountAt(text, tokens, position);
    if (wellKnownWordCount > 0) {
      const lastToken = tokens[position + wellKnownWordCount - 1] ?? token;
      if (isWellKnownName(text, { startIndex: token.startIndex, endIndex: lastToken.endIndex })) {
        const person = vault.standInForPerson(
          token.text,
          wellKnownWordCount > 1 ? lastToken.text : "",
          firstNameFacts(token.text)?.gender ?? "n",
        );
        swap(token.startIndex, lastToken.endIndex, `${person.firstName} ${person.surname}`.trim());
        position += wellKnownWordCount;
        continue;
      }
    }
    const before = textJustBefore(text, token.startIndex, 40);
    const given = firstNameFacts(token.text);
    const isInCapitals = token.text.length > 2 && token.text === token.text.toUpperCase();
    const facts = given ?? (isInCapitals ? firstNameFacts(inNameCase(token.text)) : undefined);
    const wholeRun = nameRunFrom(position);
    // "Victoria Australia": a state and its country, not a person and a surname.
    const isRegionAndCountry =
      placeNames.has(token.text.toLowerCase()) &&
      placeNames.has(wholeRun?.surname.toLowerCase() ?? "");
    const run = isRegionAndCountry ? null : wholeRun;
    const runEnd = tokens[position + (run?.wordCount ?? 1) - 1] ?? token;
    const after = textJustAfter(text, runEnd.endIndex, 20);

    if (TITLE_PATTERN.test(token.text) && isFreeSurname(next) && joinedBySpace(text, token, next)) {
      const isFirstGiven = isAFirstName(next.text);
      const named = isFirstGiven ? nameRunFrom(position + 1) : null;
      const gender: NameGender = /^(?:Mrs|Ms|Miss|Sister)\.?$/.test(token.text)
        ? "f"
        : /^(?:Mr|Father)\.?$/.test(token.text)
          ? "m"
          : (firstNameFacts(next.text)?.gender ?? "n");
      const surname = named?.surname ?? next.text;
      const person = vault.standInForPerson(named?.firstName ?? "", surname, gender);
      const wordCount = named?.wordCount ?? 1;
      const lastToken = tokens[position + wordCount] ?? next;
      swap(
        next.startIndex,
        lastToken.endIndex,
        named ? `${person.firstName} ${person.surname}` : person.surname,
      );
      knownSurnames.add(surname);
      if (named) knownFirstNames.add(named.firstName);
      position += 1 + wordCount;
      continue;
    }

    const isGreeted =
      GREETING_CUE.test(before) &&
      /^\s*(?:,|\n)/.test(after) &&
      !NOT_GREETED_BY_NAME.test(token.text);
    const isNamed = NAMING_CUE.test(before) || isGreeted;
    if (run && AUTHOR_CUE.test(before) && WORK_OF_ART_WORDS.test(text)) {
      position += run.wordCount;
      continue;
    }
    // "my teacher KNEW": a word shouted in a text that is not, and in no list of names.
    const isShouted =
      isInCapitals &&
      (facts === undefined || facts.isOrdinaryWord || facts.isLessCommon) &&
      /\p{Ll}{2}/u.test(after);
    const isRelated = RELATION_CUE.test(before) && !isShouted;
    const isASignature =
      /^\s*$/.test(before) &&
      /^\s*(?:\n|$)/.test(textJustAfter(text, runEnd.endIndex, 4)) &&
      SIGN_OFF_PATTERN.test(text.slice(Math.max(0, token.startIndex - 40), token.startIndex));
    const isAnInitialToSign = isASignature && run !== null && /^[A-Z]\.?$/.test(token.text);
    const isAnAbbreviation = given === undefined && /^[A-Z]{2,3}$/.test(token.text);
    const isSaidToBeAName =
      !isAnAbbreviation &&
      (isNamed || isRelated || isASignature) &&
      (canBeSurname(token) || isAnInitialToSign) &&
      !TITLE_PATTERN.test(token.text);
    const isAThing =
      isTheFaith(token, before, after) ||
      (token.text === "Bank" && /^ [A-Z]\b/.test(after)) ||
      isThingAfter(token) ||
      (run !== null && (isThingAfter(runEnd) || LAST_WORDS_OF_THINGS.test(runEnd.text))) ||
      NOT_A_PERSON_BEFORE.test(before);

    if (
      (facts || isSaidToBeAName) &&
      !NEVER_A_NAME.has(token.text) &&
      !NEVER_A_NAME_ABROAD.has(token.text) &&
      !(isAThing && !isSaidToBeAName)
    ) {
      const isATool = TOOL_NAMES.has(token.text) || FAMOUS_BY_ONE_NAME.has(token.text);
      const isAPlace = placeNames.has(token.text.toLowerCase()) || isNotedCity(token.text);
      const isAWordHereAbroad = isAbroad && isAWordAbroad(token.text);
      const isLessCommon = facts?.isLessCommon === true;
      const isAmbiguous =
        isAPlace || isATool || isLessCommon || isAWordHereAbroad || facts?.isOrdinaryWord === true;
      const isAloneOnItsLine = /^\s*$/.test(before) && /^\s*(?:\n|$)/.test(after);
      const hasPersonCue =
        isSaidToBeAName ||
        PERSON_CUE.test(before) ||
        PERSON_CUE_AFTER.test(after) ||
        isPairedWithAPerson(tokens[position + 1], tokens[position + 2]) ||
        isAloneOnItsLine ||
        (!isAPlace && !isATool && !(isLessCommon && isInCapitals) && WEAK_PERSON_CUE.test(before));
      const gender = facts?.gender ?? "n";
      const acceptsWithSurname =
        run !== null &&
        !(
          isInCapitals &&
          !hasPersonCue &&
          !(given === undefined && facts && isPlainFirstName(inNameCase(token.text)))
        ) &&
        (!isAmbiguous ||
          (!token.opensSentence && !isAWordHereAbroad) ||
          hasPersonCue ||
          COMMON_SURNAMES.has(run.surname) ||
          (run.wordCount > 2 && !isAWordHereAbroad));
      if (run && acceptsWithSurname) {
        const person = vault.standInForPerson(run.firstName, run.surname, gender);
        swap(token.startIndex, runEnd.endIndex, `${person.firstName} ${person.surname}`);
        knownFirstNames.add(run.firstName);
        knownSurnames.add(run.surname);
        position += run.wordCount;
        continue;
      }
      const isACapitalisedWord = isInCapitals && given === undefined;
      const isAWordHere = isChoosingAName && !isSaidToBeAName;
      const acceptsAlone =
        !isAWordHere &&
        (knownFirstNames.has(token.text) || hasPersonCue || (!isAmbiguous && !isACapitalisedWord));
      if (acceptsAlone) {
        const surnameFirst = surnameBeforeComma(text, tokens[position - 1], token);
        const person = vault.standInForPerson(token.text, surnameFirst?.text ?? "", gender);
        if (surnameFirst && !claimed.overlaps(surnameFirst)) {
          swap(surnameFirst.startIndex, surnameFirst.endIndex, person.surname);
          knownSurnames.add(surnameFirst.text);
        }
        swap(token.startIndex, token.endIndex, person.firstName);
        knownFirstNames.add(token.text);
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
  spans.push(...lowerCaseNames(text, vault, claimed));
  return spans;
}

/** The surname of "Lee, Sarah" on a line of its own, as lists and forms write it. */
function surnameBeforeComma(
  text: string,
  previous: WordToken | undefined,
  firstName: WordToken,
): WordToken | null {
  if (!canBeSurname(previous) || text.slice(previous.endIndex, firstName.startIndex) !== ", ") {
    return null;
  }
  const opensTheLine = /^\s*$/.test(textJustBefore(text, previous.startIndex, 40));
  const endsTheLine = /^(?: [A-Z]\.?)?\s*(?:\n|$|[,;\t])/.test(
    textJustAfter(text, firstName.endIndex, 8),
  );
  return opensTheLine && endsTheLine ? previous : null;
}
