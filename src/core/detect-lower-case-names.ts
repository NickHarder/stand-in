/**
 * Names typed in haste, without capitals: "hi im priyanka", "my wife sarah", "tell marcus".
 *
 * Lower case says nothing about what a word is, so a name counts only right after words that lead
 * to one. After "my name is" and "hi, i'm" a word nobody has listed counts too, unless it is one
 * of the things people say of themselves there ("hi im new", "my name is misspelled").
 */
import { COMMON_SURNAMES } from "../data/common-surnames.ts";
import { TOOL_NAMES } from "../data/well-known-names.ts";
import { isNotedCity, regionAndCountryNames } from "./detect-places.ts";
import { firstNameFacts, inNameCase } from "./first-names.ts";
import type { StandInVault } from "./stand-ins.ts";
import type { TextMask, TextRange } from "./text-tools.ts";
import type { DetectedSpan } from "./types.ts";

/** A relative, a friend or somebody met through work or a tenancy. */
export const RELATION =
  "wife|husband|partner|spouse|friend|best friend|son|daughter|kid|child|baby|boss|manager|coworker|co-worker|colleague|mom|mum|mother|dad|father|brother|sister|cousin|aunt|uncle|niece|nephew|grandma|grandpa|grandmother|grandfather|girlfriend|boyfriend|gf|bf|fianc[eé]e?|roommate|flatmate|housemate|neighbou?r|patient|student|teacher|tutor|therapist|landlord|landlady|ex|ex-wife|ex-husband|stepson|stepdaughter|supervisor";

/** A word that may be a name written in lower case, without the "'s" after it. */
const WORD = "[a-z][\\p{L}-]+(?:['’](?!s\\b)\\p{L}+)?";

/** What ends a clause just after a name: "im priyanka, ", "im priyanka and", "im priyanka from". */
const CLAUSE_END = "(?=\\s*(?:[,.!?;:)\\n]|$)|\\s+(?:and|but|from|here|again)\\b)";

/** "my name is sarah lee": a full name, of up to three words. */
const NAMING_PATTERN = new RegExp(
  `\\b(?:my name is|my name['’]?s|me llamo|je m['’]appelle|ich hei(?:ß|ss)e|mi chiamo|me chamo)\\s+(${WORD}(?: ${WORD}){0,2})`,
  "giu",
);

/** "hi im priyanka", "hey its deshawn again", "hello there, this is mateusz". */
const GREETING_AND_NAME_PATTERN = new RegExp(
  `(?:^|\\n|[.!?] )[ \\t]*(?:hi|hey|hello|hiya)(?: there| all| everyone| again)?[,.!]? (?:i['’]?m|i am|it['’]?s|this is) (${WORD}(?: ${WORD})?)${CLAUSE_END}`,
  "giu",
);

/** "i'm beth", "my sister imogen": a name the lists know. */
const INTRODUCTION_PATTERN = new RegExp(
  `\\b(?:i['’]?m|i am|(?:my|our)\\s+(?:${RELATION}|nanny|babysitter|doctor|dentist|lawyer)(?: is)?(?: called| named)?,?)\\s+(${WORD})`,
  "giu",
);

/** "hi, oksana here": who is writing. */
const GREETING_AND_HERE_PATTERN = new RegExp(
  `(?:^|\\n)[ \\t]*(?:(?:hi|hey|hello)[,!]? )?(${WORD}) here(?=[.,!\\n]|$)`,
  "giu",
);

/** "call me bex,", "everyone calls me teddy": a name of one's own, listed or not. */
const NICKNAME_PATTERN = new RegExp(
  `(?:(?:^|[\\n.!?,;] ?|\\b(?:just|can|please|and) )call|\\b(?:everyone|everybody|people|friends|family) calls?) me (${WORD})(?=\\s*(?:[,.!?\\n]|$))`,
  "giu",
);

/** "it's mateusz here", "tell marcus", "thanks, katarzyna". */
const ADDRESSED_PATTERN = new RegExp(
  [
    `\\b(?:tell|ask|told|asked|remind|email to|letter to|message to|text to|reply to|hi|hey|hello|dear|named) (${WORD})`,
    `\\b(?:thanks,|thank you,) (${WORD})(?=\\s*(?:[,.!?\\n]|$))`,
    `\\bit['’]?s (${WORD})(?= (?:here|again)\\b)`,
    `(?:^|\\n)[ \\t]*(?:best|regards|best regards|kind regards|thanks|thank you|many thanks|cheers|love|sincerely)[,.!]?[ \\t]*\\n+[ \\t]*(${WORD})(?=\\s*$)`,
  ].join("|"),
  "giu",
);

/** "i work with oluwaseun": words that lead to a thing as often, so only for well-known names. */
const COMPANION_PATTERN = new RegExp(
  `\\b(?:work|worked|working|live|living|spoke|talked|argued|met|meeting|lunch|dinner|call) with (${WORD})`,
  "giu",
);

/** "dr. okafor", "mrs patel": a title, then a surname. */
const TITLED_PATTERN = new RegExp(
  `(?<![\\p{L}\\d&])(?:mr\\.?|mrs\\.?|ms\\.|dr\\.|prof\\.) (${WORD})`,
  "gu",
);

/** Common first names that are also words, taken as names after "i'm" all the same. */
const NAMES_THOUGH_WORDS: ReadonlySet<string> = new Set(
  "nick mike matt tom rob john jack mark harry peter maria heather amber lily billy bobby carol sue will josh".split(
    " ",
  ),
);

/** Words that may follow a lower-case name and are no surname. */
const NOT_A_SURNAME =
  /^(?:and|from|i|im|i'm|i’m|a|an|the|but|or|so|is|was|with|who|at|in|on|to|for|here|again|please|can|could|my|we|you|not|also|y|et|und|e)$/i;

/** What people say after "hi, i'm" or "my name is" that is no name. */
const SAID_OF_ONESELF: ReadonlySet<string> = new Set(
  `a able about abroad absent actually afraid after against alive all allergic almost alone already
  also always american amateur an angry annoyed anonymous another anxious apparently around as asian
  asleep assistant at australian autistic available awake aware away awful awkward back bad bald
  basic bankrupt because behind better big bilingual bipolar black blank blind blocked blue bored
  brazilian brilliant british broke broken brown burnt busy but by calm canadian careful catholic
  celiac certain chinese christian close clueless clumsy coeliac cold colorblind comfortable common
  complicated confident confidential conservative content correct crap crazy cute cool curious
  currently dad dead deaf deep definitely dehydrated depressed desperate diabetic different dizzy
  done down driver drunk dumb dutch dyslexic early east easy eager either else empty english enough
  epileptic essential even exactly excellent exempt extra extremely fair fairly false famous far fast
  fat female filipino final finally fine first flat flexible fluent foreign former free freelance
  french fresh friday friendly frugal full fun funny furious gay genuinely german glad gluten gone
  good grateful great greek green guilty half happy hard harder healthy heartbroken helpless here
  hindu home homeless homesick honest hopeful hopeless hot huge human hungry ill illegal immune
  important impatient impossible in indecisive independent indian infertile inside insomniac insecure
  international introvert irish israeli it italian japanese jealous jetlagged jewish jobless just
  kind kinda korean lactose last late lately later lazy leaving left legal lesbian less literally
  little local lonely long lost low lucky mad maintenance male manager married maybe me mean
  mediocre mexican middle miserable missing mom monday more mostly mum muslim my myself nauseous
  near nearly neither nervous neurodivergent never new next nice no nobody normal not nothing now
  numb nurse obese obsessed obviously odd of off ok okay old on once one online only open optional
  or other our out outdated outside over overweight painful pakistani paralyzed part partially
  passionate patient perfect perhaps pescatarian polish poor possible possibly posh pregnant
  pretty private probably productive professional proud public quick quiet quite random rare raw
  ready really red relevant remote responsible restless retired rich right rough rude running
  russian sad safe same saturday scottish secret self selfish semi serious severe short shy sick
  silly simple single skinny sleepy slow small smart so sober some somewhat sorry sore spanish
  spelt spelled spontaneous stable stuck student stupid suicidal sunday super supposed sure
  sweaty swedish swiss tall teacher terrible terrified that the their then there these thin third
  this thirsty tiny tired to today together tomorrow tonight too torn trans transgender trapped true
  tuesday turkish ugly ukrainian unable uncertain under unemployed unfit unhappy uninsured unique
  unknown unlucky unsure until unusual unwell up upset urgent useless usually vegan vegetarian
  very visiting vulnerable waiting warm we weak wednesday weird well welsh what white why wide
  willing with without wondering working worried worse worth wrong yes young your yours written babe honey names asap anytime whenever sir madam boss nuts picky paranoid
  naive cynical sentimental insane nerdy`.split(/\s+/),
);

/** Endings of what one does or feels: "looking", "confused", "helpful", "homeless". */
const ENDING_OF_A_WORD = /(?:ing|ed|ful|less|ous|ive|able|ible|ish|ly|ist|ian|est|ical)$/;

/** Words after a title in lower case that are no surname. */
const NOT_A_TITLED_SURNAME =
  /^(?:pepper|dre|seuss|who|strange|and|or|is|was|said|says|told|office|visit|appointment|right|perfect|president|chairman|beast|bean)$/;

/** What a cue has to say of the word after it for the word to be a name. */
type Trust = "names-it" | "introduces" | "addresses" | "mentions";

/** Whether a word is, as said or heard, no name: a verb, a feeling, a kind of person. */
function isSaidOfOneself(word: string): boolean {
  return SAID_OF_ONESELF.has(word) || ENDING_OF_A_WORD.test(word) || word.length < 3;
}

/** Whether a word in lower case is a name, after a cue of that trust. */
function isAName(
  word: string,
  trust: Trust,
  endsTheClause: boolean,
  hasASurname: boolean,
): boolean {
  const facts = firstNameFacts(inNameCase(word));
  if (trust === "names-it") {
    return facts
      ? !facts.isOrdinaryWord || endsTheClause || !isSaidOfOneself(word)
      : endsTheClause && !(hasASurname ? SAID_OF_ONESELF.has(word) : isSaidOfOneself(word));
  }
  if (!facts) return false;
  if (trust === "introduces") {
    return !facts.isOrdinaryWord || (NAMES_THOUGH_WORDS.has(word) && endsTheClause);
  }
  if (facts.isOrdinaryWord || word.length < 4) return false;
  if (TOOL_NAMES.has(inNameCase(word)) || isNotedCity(word)) return false;
  if (regionAndCountryNames().has(word)) return false;
  return trust === "addresses" || !facts.isLessCommon;
}

/** How many of the words given as a name are one, by what follows them. */
function wordCountOfName(words: readonly string[], after: string): number {
  const endsAfter = new RegExp(`^${CLAUSE_END}`, "u");
  const first = words[0] ?? "";
  const rest = words.slice(1);
  const wordsBeforeAnother = rest.findIndex((word) => NOT_A_SURNAME.test(word));
  const surnames = wordsBeforeAnother === -1 ? rest : rest.slice(0, wordsBeforeAnother);
  const reachesAnEnd = wordsBeforeAnother !== -1 || endsAfter.test(after);
  if (surnames.length > 0 && reachesAnEnd && !surnames.some(isSaidOfOneself)) {
    return 1 + surnames.length;
  }
  const isCommonSurname = COMMON_SURNAMES.has(inNameCase(rest[0] ?? ""));
  return isCommonSurname && firstNameFacts(inNameCase(first)) ? 2 : 1;
}

/** Find the names written in lower case, and every later mention of each. */
export function lowerCaseNames(
  text: string,
  vault: StandInVault,
  claimed: TextMask,
): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  const firstNamesFound = new Set<string>();

  const isTaken = (range: TextRange): boolean =>
    claimed.overlaps(range) ||
    spans.some((span) => range.startIndex < span.endIndex && span.startIndex < range.endIndex);

  /** Swap the words of a name that start at an index, unless something else claimed them. */
  const swap = (startIndex: number, words: readonly string[], isASurname = false): void => {
    const written = words.join(" ");
    const range = { startIndex, endIndex: startIndex + written.length };
    if (isTaken(range)) return;
    const firstName = isASurname ? "" : (words[0] ?? "");
    const surname = isASurname ? written : words.slice(1).join(" ");
    const gender = firstNameFacts(inNameCase(firstName))?.gender ?? "n";
    const person = vault.standInForPerson(firstName, surname, gender);
    const standIn = [person.firstName, person.surname].filter((part) => part !== "").join(" ");
    spans.push({ ...range, category: "name", kind: "swapped", ladder: [written, standIn] });
    if (firstName !== "") firstNamesFound.add(firstName);
  };

  const search = (pattern: RegExp, trust: Trust, lengthAfterTheName = 0): void => {
    for (const match of text.matchAll(pattern)) {
      const named = match.slice(1).find((group) => group !== undefined) ?? "";
      const words = named.split(" ");
      const first = words[0] ?? "";
      // The patterns ignore case for the cue's sake; a name with a capital is found elsewhere.
      if (first === "" || named !== named.toLowerCase()) continue;
      const startIndex = match.index + match[0].length - lengthAfterTheName - named.length;
      const after = text.slice(startIndex + named.length, startIndex + named.length + 8);
      const wordCount = wordCountOfName(words, after);
      const afterFirst = text.slice(startIndex + first.length, startIndex + first.length + 8);
      const endsTheClause = wordCount > 1 || new RegExp(`^${CLAUSE_END}`, "u").test(afterFirst);
      if (isAName(first, trust, endsTheClause, pattern === NAMING_PATTERN && wordCount > 1))
        swap(startIndex, words.slice(0, wordCount));
    }
  };

  search(NAMING_PATTERN, "names-it");
  search(GREETING_AND_NAME_PATTERN, "names-it");
  search(GREETING_AND_HERE_PATTERN, "introduces", " here".length);
  search(NICKNAME_PATTERN, "names-it");
  search(INTRODUCTION_PATTERN, "introduces");
  search(ADDRESSED_PATTERN, "addresses");
  search(COMPANION_PATTERN, "mentions");
  for (const match of text.matchAll(TITLED_PATTERN)) {
    const surname = match[1] ?? "";
    if (NOT_A_TITLED_SURNAME.test(surname) || surname.length < 3) continue;
    swap(match.index + match[0].length - surname.length, [surname], true);
  }
  for (const firstName of firstNamesFound) {
    if (firstNameFacts(inNameCase(firstName))?.isOrdinaryWord || firstName.length < 4) continue;
    const mentions = new RegExp(`(?<![\\p{L}\\d@._-])${firstName}(?![\\p{L}\\d@_-])`, "gu");
    for (const mention of text.matchAll(mentions)) swap(mention.index, [firstName]);
  }
  return spans;
}
