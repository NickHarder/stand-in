/**
 * Schools and employers, generalised by kind: "University of Michigan" becomes "a top law school"
 * for a law student, then "a law school", then "a university"; "Deloitte" becomes "a large
 * consulting firm", then "a consulting firm", then "a company".
 *
 * A school is a run of capitalised words around "University", "College", "School", "Academy" or
 * "Institute", or a short name from the hand-written list. An employer is a name from the
 * hand-written list, or a capitalised name ending "Inc", "LLC", "Ltd" and the like, and counts only
 * where the text is about work.
 */
import { KNOWN_EMPLOYERS } from "../data/employers.ts";
import { KNOWN_SCHOOLS, TOP_TIER_FULL_NAMES } from "../data/institutions.ts";
import { isNotedCity, regionAndCountryNames } from "./detect-places.ts";
import { isPlainFirstName } from "./first-names.ts";
import {
  textJustAfter,
  textJustBefore,
  type WordToken,
  withIndefiniteArticle,
  wordTokensOf,
} from "./text-tools.ts";
import type { DetectedSpan } from "./types.ts";

/** Words that make a run of capitalised words a school. */
const SCHOOL_KEYWORDS =
  /^(?:University|College|School|Academy|Institute|Polytechnic|Conservatory|Seminary|Universität|Université|Universidad)$/;

/** Small words a school's name may hold between its capitalised words. */
const SCHOOL_JOINERS = /^(?:of|at|and|for|the|de|&)$/;

/** Capitalised words that open a sentence or a phrase and are never part of a school's name. */
const NOT_A_NAME_WORD =
  /^(?:My|Our|Your|Their|His|Her|The|A|An|This|That|These|Those|I|In|At|To|From|For|And|But|Or|So|If|When|While|After|Before|Since|Med|Law|Grad|Graduate|Business|High|Middle|Elementary|Primary|Community|Public|Private|State|Online|Local|Catholic|Boarding|Night|Summer|Sunday|Every|Each|Some|Any|No|Yes|Dear|Hi|Hello)$/;

/** Words before a short school name that say it is a school. */
const SCHOOL_CUE =
  /\b(?:at|from|to|attend|attends|attended|attending|study at|studied at|studying at|student at|graduate of|graduated from|alum of|alumna of|alumnus of|admitted to|accepted to|accepted into|applying to|applied to|transfer to|transferred to|enrolled at|go to|went to|going to)\s+$/i;

/** Words just before a university that say what kind of school a university is, for the person writing. */
const FIELD_CUES: ReadonlyArray<{ pattern: RegExp; schoolKind: string }> = [
  {
    pattern: /\b(?:law student|law school|1L|2L|3L|J\.?D\.? student|the bar exam)\b/i,
    schoolKind: "law school",
  },
  {
    pattern: /\b(?:med(?:ical)? student|med school|medical school|M\.?D\.? student|MS[1-4])\b/i,
    schoolKind: "medical school",
  },
  { pattern: /\b(?:MBA|business school|B-school)\b/i, schoolKind: "business school" },
];

/** How far before a university's name, in characters, what the person studies may stand. */
const FIELD_CUE_CHARACTERS = 60;

/** What kind of school a written name says it is. */
function schoolKindOf(written: string): string {
  if (/Law School|School of Law|College of Law|Law Center/i.test(written)) return "law school";
  if (/Medical School|School of Medicine|College of Medicine|Medical College/i.test(written))
    return "medical school";
  if (
    /Business School|School of Business|School of Management|Graduate School of Business/i.test(
      written,
    )
  )
    return "business school";
  if (/High School|Secondary School|Grammar School|Sixth Form/i.test(written)) return "high school";
  if (/Middle School|Junior High/i.test(written)) return "middle school";
  if (/Elementary|Primary/i.test(written)) return "primary school";
  if (/Community College/i.test(written)) return "community college";
  if (/Academy|School/i.test(written)) return "school";
  if (/College/i.test(written) && !/University/i.test(written)) return "college";
  return "university";
}

/** The plain kind a school falls back to at the top rung. */
function broadKindOf(schoolKind: string): string {
  return /high|middle|primary|^school$/.test(schoolKind)
    ? "school"
    : /college/.test(schoolKind)
      ? "college"
      : "university";
}

/** The name a school is looked up by on the "top" list. */
function topListKey(written: string): string {
  return written
    .toLowerCase()
    .replace(/^the\s+/, "")
    .replace(
      /\s+(?:law school|business school|medical school|school of law|school of medicine)$/,
      "",
    )
    .trim();
}

/** The ladder for a school: as written, kind and tier, kind, broad kind. */
function schoolLadder(
  written: string,
  writtenKind: string,
  isTopTier: boolean,
  textBefore: string,
): string[] {
  const fieldKind =
    writtenKind === "university"
      ? FIELD_CUES.find((cue) => cue.pattern.test(textBefore))?.schoolKind
      : undefined;
  const kind = fieldKind ?? writtenKind;
  const broad = broadKindOf(kind);
  const startsWithThe = /^the\s/i.test(written);
  const article = withIndefiniteArticle;
  const casing = (phrase: string): string =>
    /^The\s/.test(written) ? phrase.charAt(0).toUpperCase() + phrase.slice(1) : phrase;
  const rungs = [isTopTier ? article(`top ${kind}`) : article(kind), article(kind), article(broad)];
  const unique = rungs
    .filter((rung, position) => rungs.indexOf(rung) === position)
    .map((rung) => (startsWithThe ? casing(rung) : rung));
  return [written, ...unique];
}

/**
 * Whether the small word after a school's name so far leads to more of the name ("University of
 * Michigan", "School of Arts and Sciences") and not to the rest of the sentence ("Lincoln High
 * School and I'm 41").
 */
function joinsMoreOfTheName(
  text: string,
  tokens: readonly WordToken[],
  keywordPosition: number,
  last: number,
): boolean {
  const joiner = tokens[last + 1];
  const afterJoiner = tokens[last + 2];
  const following = afterJoiner?.text === "the" ? tokens[last + 3] : afterJoiner;
  if (!joiner || !following?.isCapitalised) return false;
  if (NOT_A_NAME_WORD.test(following.text) || /^I['’]/.test(following.text)) return false;
  if (joiner.text === "of" || joiner.text === "&") return true;
  const nameSoFar = text.slice(tokens[keywordPosition]?.startIndex ?? 0, joiner.startIndex);
  if (joiner.text === "and") return /\bof\b/.test(nameSoFar);
  return joiner.text === "at" && /^(?:University|College)(?: of [\p{L} ]+)?\s$/u.test(nameSoFar);
}

/** "goes to Lincoln Elementary", "teaches at Roosevelt High": a school without the word "School". */
const SCHOOL_WITHOUT_THE_WORD_PATTERN =
  /(?:\b(?:at|to|from|attends?|attended|near)\s+|\b[Ss]chool \()((?:[A-Z][\p{L}'’.-]+ ){1,3}(?:Elementary|Primary|Middle|High|Montessori|Preschool|Kindergarten))\b(?!\s+(?:[A-Z]|School))/gu;

/** Find the schools named without the word "School". */
function detectSchoolsWithoutTheWord(text: string): DetectedSpan[] {
  return [...text.matchAll(SCHOOL_WITHOUT_THE_WORD_PATTERN)].map((match) => {
    const written = match[1] ?? "";
    const kind = schoolKindOf(`${written} School`);
    const endIndex = match.index + match[0].length;
    return {
      startIndex: endIndex - written.length,
      endIndex,
      category: "school",
      kind: "generalised",
      ladder: schoolLadder(written, kind, false, ""),
    };
  });
}

/** Find the schools in a text written out with "University", "College" and the like. */
function detectWrittenOutSchools(text: string, tokens: readonly WordToken[]): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  let consumedUpTo = -1;
  tokens.forEach((token, position) => {
    if (!SCHOOL_KEYWORDS.test(token.text) || token.startIndex < consumedUpTo) {
      return;
    }
    let first = position;
    while (first > 0) {
      const previous = tokens[first - 1];
      const gapText = previous ? text.slice(previous.endIndex, tokens[first]?.startIndex ?? 0) : "";
      if (!previous || !/^\s+$/.test(gapText)) break;
      if (previous.isCapitalised && !NOT_A_NAME_WORD.test(previous.text)) {
        first -= 1;
      } else if (
        /^(?:Law|Medical|Business|High|Middle|Elementary|Primary|Community|Graduate|State)$/.test(
          previous.text,
        ) &&
        first - 1 > 0 &&
        tokens[first - 2]?.isCapitalised &&
        !NOT_A_NAME_WORD.test(tokens[first - 2]?.text ?? "")
      ) {
        first -= 1;
      } else if (
        SCHOOL_JOINERS.test(previous.text) &&
        first - 2 >= 0 &&
        tokens[first - 2]?.isCapitalised &&
        !NOT_A_NAME_WORD.test(tokens[first - 2]?.text ?? "")
      ) {
        first -= 2;
      } else {
        break;
      }
    }
    let last = position;
    while (last + 1 < tokens.length) {
      const next = tokens[last + 1];
      const current = tokens[last];
      const gapText = next && current ? text.slice(current.endIndex, next.startIndex) : "";
      if (!next || !/^(?:\s+|,\s*)$/.test(gapText)) break;
      const isCommaGap = gapText.includes(",");
      if (
        !isCommaGap &&
        next.isCapitalised &&
        (SCHOOL_KEYWORDS.test(next.text) ||
          /^(?:Law|Medical|Business|Graduate)$/.test(next.text) ||
          SCHOOL_JOINERS.test(tokens[last]?.text ?? "") ||
          last > position)
      ) {
        last += 1;
      } else if (!isCommaGap && joinsMoreOfTheName(text, tokens, position, last)) {
        last += /^(?:of|for) the$/.test(
          text.slice(next.startIndex, tokens[last + 2]?.endIndex ?? 0),
        )
          ? 3
          : 2;
      } else if (
        isCommaGap &&
        /^(?:University of California)$/i.test(
          text.slice(tokens[first]?.startIndex ?? 0, current?.endIndex ?? 0),
        ) &&
        next.isCapitalised
      ) {
        last += 1;
      } else {
        break;
      }
    }
    const firstToken = tokens[first];
    const lastToken = tokens[last];
    if (!firstToken || !lastToken) {
      return;
    }
    const nameTokens = tokens
      .slice(first, last + 1)
      .filter(
        (candidate) =>
          candidate.isCapitalised &&
          !SCHOOL_KEYWORDS.test(candidate.text) &&
          !/^(?:Law|Medical|Business|Graduate|High|Middle|Elementary|Primary|Community|State)$/.test(
            candidate.text,
          ),
      );
    if (nameTokens.length === 0) {
      return;
    }
    const theBefore = /\bthe\s+$/i.exec(textJustBefore(text, firstToken.startIndex, 5));
    const startIndex = firstToken.startIndex - (theBefore?.[0].length ?? 0);
    const written = text.slice(startIndex, lastToken.endIndex);
    const isTopTier = TOP_TIER_FULL_NAMES.has(topListKey(written));
    spans.push({
      startIndex,
      endIndex: lastToken.endIndex,
      category: "school",
      kind: "generalised",
      ladder: schoolLadder(
        written,
        schoolKindOf(written),
        isTopTier,
        textJustBefore(text, startIndex, FIELD_CUE_CHARACTERS),
      ),
    });
    consumedUpTo = lastToken.endIndex;
  });
  return spans;
}

/** Escape a string for a regular expression. */
function escapedForPattern(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** One alternation of names, the longest first so "Morgan Stanley" beats "Morgan". */
function alternationOf(names: readonly string[]): string {
  return [...names]
    .sort((first, second) => second.length - first.length)
    .map(escapedForPattern)
    .join("|");
}

/** The school each short name is, by that name. */
const SCHOOL_BY_SHORT_NAME = new Map(
  KNOWN_SCHOOLS.flatMap((school) => school.names.map((name) => [name, school] as const)),
);

/** Any school's short name, maybe with the faculty after it, as one pattern read once. */
const SHORT_SCHOOL_PATTERN = new RegExp(
  `(?<![\\p{L}])(${alternationOf([...SCHOOL_BY_SHORT_NAME.keys()])})(?:\\s+(?:Law School|Business School|Medical School|Law|Med|Business|Medicine))?(?![\\p{L}])`,
  "gu",
);

/** The schools whose short name is no other word, by that name in lower case. "eth" is a coin. */
const SCHOOL_BY_LOWER_CASE_NAME = new Map(
  KNOWN_SCHOOLS.filter((school) => !school.needsSchoolContext).flatMap((school) =>
    school.names
      .filter((name) => name !== "ETH")
      .map((name) => [name.toLowerCase(), school] as const),
  ),
);

/** "a sophomore at umass", "i go to nyu": such a school without capitals, where study is said. */
const LOWER_CASE_SCHOOL_PATTERN = new RegExp(
  `(?<=\\b(?:student|stud(?:y|ies|ied|ying)|freshman|sophomore|junior|senior|go|goes|went|degree|phd|major|graduated|accepted|admitted|transferred|rejected|dropped out)(?: \\p{L}+)? (?:at|to|from|into|by|of) )(?:${alternationOf([...SCHOOL_BY_LOWER_CASE_NAME.keys()])})(?![\\p{L}\\d-])`,
  "gu",
);

/** Find the schools known by a short name written without capitals. */
function detectLowerCaseSchools(text: string): DetectedSpan[] {
  return [...text.matchAll(LOWER_CASE_SCHOOL_PATTERN)].map((match) => ({
    startIndex: match.index,
    endIndex: match.index + match[0].length,
    category: "school",
    kind: "generalised",
    ladder: schoolLadder(
      match[0],
      "university",
      SCHOOL_BY_LOWER_CASE_NAME.get(match[0])?.isTopTier ?? false,
      textJustBefore(text, match.index, FIELD_CUE_CHARACTERS),
    ),
  }));
}

/** Find the schools known by a short name. */
function detectShortNamedSchools(text: string): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  for (const match of text.matchAll(SHORT_SCHOOL_PATTERN)) {
    const school = SCHOOL_BY_SHORT_NAME.get(match[1] ?? "");
    const before = textJustBefore(text, match.index, 30);
    const namesTheFaculty = /\s(?:Law School|Business School|Medical School)$/.test(match[0]);
    const previous = spans.at(-1);
    const isListedWithASchool =
      previous !== undefined &&
      /^(?:,|,? and|,? or) $/.test(text.slice(previous.endIndex, match.index));
    const isASchoolHere = SCHOOL_CUE.test(before) || namesTheFaculty || isListedWithASchool;
    if (!school || (school.needsSchoolContext && !isASchoolHere)) {
      continue;
    }
    const isAnAdjective =
      /\b(?:the|a|an)\s+$/i.test(before) && match[0] === match[1] && !SCHOOL_CUE.test(before);
    if (isAnAdjective) continue;
    const writtenKind = schoolKindOf(
      match[0]
        .replace(/\s+Law$/, " Law School")
        .replace(/\s+(?:Med|Medicine)$/, " Medical School")
        .replace(/\s+Business$/, " Business School"),
    );
    spans.push({
      startIndex: match.index,
      endIndex: match.index + match[0].length,
      category: "school",
      kind: "generalised",
      ladder: schoolLadder(
        match[0],
        writtenKind,
        school.isTopTier,
        textJustBefore(text, match.index, FIELD_CUE_CHARACTERS),
      ),
    });
  }
  return spans;
}

/** Words just before an employer's name that make it where somebody works. */
const WORKPLACE_BEFORE =
  /(?:\b(?:at|for|with|joined|joining|join|left|leaving|quit|from)\s+(?:the\s+)?|\bex-|\bformerly\s+|\b(?:engineer|manager|analyst|developer|designer|consultant|associate|accountant|director|lead|head|intern|nurse|recruiter|scientist|marketing|sales)s?\s*[,@|–-]\s*)$/i;

/** Words just after an employer's name that make it where somebody works. */
const WORKPLACE_AFTER =
  /^(?:['’]s)?\s+(?:engineer|interview|offer|recruiter|employee|manager|job|intern|internship|office|team|contract|colleague|coworker|salary|onboarding|offered|hired|fired|laid)/i;

/** Words near an employer's name that say the text is about work. */
const WORK_CUE =
  /\b(?:work|works|worked|working|job|jobs|employ\w*|intern\w*|join\w*|offer|hired|career|position|role|engineer|manager|analyst|developer|designer|consultant|nurse|lawyer|associate|accountant|team|boss|colleague|coworker|co-worker|salary|promotion|recruiter|interview\w*|quit|fired|supervisor|laid off|layoffs?|onboarding|contract|staff|employee|lead|ex|formerly|doctor|dr|psychiatrist|therapist|surgeon|dentist|paralegal|attorney)\b/i;

/** "at Acme Inc", "for Northwind Traders LLC". */
const COMPANY_SUFFIX_PATTERN =
  /\b(?:[A-Z][\p{L}&'’.-]*\s+){1,4}(?:Inc|LLC|Ltd|Limited|Corp|Corporation|Co|Company|Group|GmbH|PLC|plc|LLP|Partners|Holdings|Technologies|Labs|Solutions)\b\.?/gu;

/** The ladder for an employer: as written, size and sector, sector, "a company". */
function employerLadder(written: string, sector: string | null): string[] {
  const article = withIndefiniteArticle;
  if (!sector) {
    return [written, "a company"];
  }
  const broad = /firm$/.test(sector) ? "firm" : "company";
  const rungs = [article(`large ${sector}`), article(sector), article(broad)];
  return [written, ...rungs.filter((rung, position) => rungs.indexOf(rung) === position)];
}

/** The sector of each large employer, by every way its name is written. */
const SECTOR_BY_NAME = new Map(
  KNOWN_EMPLOYERS.flatMap((employer) =>
    employer.names.map((name) => [name, employer.sector] as const),
  ),
);

/** Any large employer's name, as one pattern read once. */
const EMPLOYER_PATTERN = new RegExp(
  `(?<![\\p{L}&])(?:${alternationOf([...SECTOR_BY_NAME.keys()])})(?![\\p{L}&])`,
  "gu",
);

/** As above, by the names in lower case. */
const SECTOR_BY_LOWER_CASE_NAME = new Map(
  [...SECTOR_BY_NAME].flatMap(([name, sector]) => {
    const lower = name.toLowerCase();
    return [[lower, sector] as const, [lower.replace(/['’]/g, ""), sector] as const];
  }),
);

/** Any large employer's name typed without capitals. */
const LOWER_CASE_EMPLOYER_PATTERN = new RegExp(
  `(?<![\\p{L}&])(?:${alternationOf([...SECTOR_BY_LOWER_CASE_NAME.keys()])})(?![\\p{L}&])`,
  "gu",
);

/** "I work at Fernwood", "a job at Dell": a workplace by what is said of it, whatever its name. */
const WORKPLACE_BY_PHRASE_PATTERN =
  /\b(?:work|works|worked|working|job|employed|interned|interning|internship|engineer|manager|analyst|developer|designer|consultant|accountant|director|paralegal|lawyer|attorney|assistant|barista|cashier|technician|recruiter|scientist|intern)\s+(?:at|for)\s+(?:the\s+)?([A-Z][\p{L}\d&'’-]+(?: [A-Z][\p{L}\d&'’-]+){0,2})/gu;

/** The same where another language says it, or work ends or starts: "chez Decathlon", "laid off from". */
const WORKPLACE_BY_OTHER_PHRASE_PATTERN =
  /\b(?:(?:manage|lead|run|supervise|managing|leading)(?: \p{Ll}+){1,5} at|(?:travaill\p{L}*|emploi|poste|stage|bosse) chez|(?:arbeite|arbeitet|gearbeitet|Job|Stelle|Praktikum|Ausbildung) bei|(?:trabajo|trabajaba) (?:en|para)|(?:lavoro|lavoravo) (?:da|per|presso)|(?:laid off|let go|fired) (?:from|by)|(?:job )?offer from|interview(?:ing|ed)? (?:at|with)|(?:drives?|cooks?|cleans?|freelanced?|temps) (?:for|at)) ([A-Z][\p{L}\d&'’-]+(?: [A-Z][\p{L}\d&'’-]+){0,2})/gu;

/** "i work at target": a large employer in lower case, only where work is said outright. */
const LOWER_CASE_WORKPLACE_BEFORE =
  /\b(?:work|works|worked|working|job|shift|employed|interned|interning|internship|interview(?:ing|ed)?|engineer|manager|analyst|developer|designer|consultant|accountant|cashier|recruiter|offer|laid off|let go|hired|fired)\s+(?:at|for|with|from)\s+$/i;

/** "goes to Stuyvesant", "studies nursing at Marquette": a school by what is said of it. */
const SCHOOL_BY_PHRASE_PATTERN =
  /\b(?:(?:goes|go|went|going) to|got into|(?:accepted|admitted|transferred) (?:to|into|at)|enrolled (?:at|in)|(?:study|studies|studied|studying)(?: \p{L}+){0,3} at|(?:freshman|sophomore|junior|senior|student|degree|PhD|master['’]?s|bachelor['’]?s) (?:at|from)|graduated from|attends?|attended|attending) ([A-Z][\p{L}'’-]+(?: [A-Z][\p{L}'’-]+)?)/gu;

/** Places people "go to" that are no school, beside a school word or not: "NYC", "Regent Palace". */
const NOT_A_SCHOOL_TO_GO_TO =
  /^(?:\p{Lu}{2,4}|Chuck.*|.*(?:Palace|Park|Mall|Beach|Castle|Tower|Museum|Zoo|Stadium|Arena|Market|Disney\p{L}*))$/u;

/** What says that a school is meant, where the phrase alone does not. */
const SCHOOL_LIFE =
  /\b(?:exams?|homework|grades?|\d+th grade|class(?:es|mates?)?|semester|tuition|school|teachers?|freshman|sophomore|SATs?|GCSEs?|A-levels|dorms?|campus|major|degree|principal|PTA)\b/i;

/** "our Chicago office": which office narrows down who is writing. */
const OFFICE_PATTERN = /\b(?:my|our|their) ([A-Z][\p{L}]+(?: [A-Z][\p{L}]+)?) office\b/gu;

/** Capitalised words after "work at" or "work for" that name no company. */
const NOT_A_COMPANY =
  /^(?:Mr|Mrs|Ms|Miss|Dr|Prof|Dad|Daddy|Mom|Mommy|Mum|Mummy|Grandma|Grandpa|Granny|Uncle|Aunt|Auntie|God|Christmas|Easter|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|I|Home|Windows|Mac|Linux|Android|iOS|Python|Chrome)\b/;

/** "a startup called Fernwood", "my bakery, named Crumb". */
const NAMED_BUSINESS_PATTERN =
  /\b(?:startup|start-up|company|business|firm|agency|charity|nonprofit|studio|shop|store|restaurant|bakery|practice)\s+(?:called|named)\s+([A-Z][\p{L}\d&'’-]+(?: (?:(?:&|and|of|the) )?[A-Z][\p{L}\d&'’-]+){0,2})/gu;

/** "the books for Henderson Plumbing": a small business by what it says it does. */
const TRADE_NAME_PATTERN =
  /\b(?:at|for|with|from|by|join|joined|left|quit) (?:the )?((?:[A-Z][\p{L}'’&-]+ ){1,3}(?:Plumbing|Roofing|Construction|Builders|Electric|Electrical|Landscaping|Bakery|Motors|Dental|Realty|Insurance|Consulting|Logistics|Catering|Cleaning|Brewery|Pharmacy|Accounting|Accountants|Solicitors|Carpentry|Joinery|Interiors|Trucking|Haulage|Veterinary|Daycare))(?![\p{L}]| [A-Z])/gu;

/** "Whitfield & Sons", "Hale and Associates": a firm by the way its name ends. */
const FAMILY_FIRM_PATTERN =
  /\b(?:[A-Z][\p{L}'’-]+,? ){1,3}(?:&|and) (?:Sons?|Daughters?|Associates|Partners|Co)\b(?!\.? [A-Z])/gu;

/** "at Seattle Children's": a children's hospital by its short name. */
const CHILDRENS_HOSPITAL_PATTERN =
  /\b(?:at|to|from) ([A-Z]\p{L}+(?: [A-Z]\p{L}+)? Children['’]s)(?=\s*(?:[.,;!?)]|$|[a-z]))/gu;

/** "Leeds City Council": who a public worker works for. */
const COUNCIL_PATTERN =
  /\b(?:[A-Z][\p{L}'’-]+ ){1,3}(?:City|County|Borough|District|Town|Parish) Council\b/gu;

/** A hospital or clinic by its name: "St Mary's Hospital", "Riverbend Medical Center". */
const CARE_PROVIDER_PATTERN =
  /\b(?:St\.? )?(?:[A-Z][\p{L}'’-]+ ){1,3}(?:Hospital|Infirmary|Clinic|Medical Cent(?:er|re))\b/gu;

/**
 * An employer's span, its "a" or "an" made to fit: "a Google engineer" becomes "a large tech
 * company engineer", and "my Google interview" "my large tech company interview".
 */
function employerSpan(
  text: string,
  nameIndex: number,
  written: string,
  ladder: readonly string[],
): DetectedSpan {
  const wordBefore = /\b(?:(an?|the|my|our|your|his|her|their)\s+|ex-)$/i.exec(
    textJustBefore(text, nameIndex, 7),
  );
  const endIndex = nameIndex + written.length;
  const span = { endIndex, category: "employer", kind: "generalised" } as const;
  if (!wordBefore) return { ...span, startIndex: nameIndex, ladder };
  const isArticle = /^an?$/i.test(wordBefore[1] ?? "");
  const startIndex = isArticle ? nameIndex - wordBefore[0].length : nameIndex;
  const rungs = ladder.slice(1).map((rung) => (isArticle ? rung : rung.replace(/^an? /, "")));
  return { ...span, startIndex, ladder: [text.slice(startIndex, endIndex), ...rungs] };
}

/** Find the employers in a text, where it is about work. */
function detectEmployers(text: string): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  const isWorkplace = (index: number, length: number): boolean => {
    const before = textJustBefore(text, index, 60);
    const after = textJustAfter(text, index + length, 40);
    if (WORKPLACE_AFTER.test(after)) return true;
    const isAProduct = /^ [A-Z]/.test(after);
    return WORKPLACE_BEFORE.test(before) && !isAProduct && WORK_CUE.test(before + after);
  };
  for (const match of text.matchAll(EMPLOYER_PATTERN)) {
    if (!isWorkplace(match.index, match[0].length)) continue;
    spans.push(
      employerSpan(
        text,
        match.index,
        match[0],
        employerLadder(match[0], SECTOR_BY_NAME.get(match[0]) ?? null),
      ),
    );
  }
  for (const match of text.matchAll(CARE_PROVIDER_PATTERN)) {
    const leadingWords = /^(?:(?:At|The|My|Our|In|From)\s+)+/.exec(match[0])?.[0].length ?? 0;
    const written = match[0].slice(leadingWords);
    const kind = /Hospital|Infirmary/.test(written) ? "a hospital" : "a clinic";
    if (
      /^(?:General|Children['’]s|Local|Hospital|Clinic|Medical)\s*(?:Hospital|Clinic|Cent)?/.test(
        written,
      )
    )
      continue;
    spans.push(employerSpan(text, match.index + leadingWords, written, [written, kind]));
  }
  for (const match of text.matchAll(TRADE_NAME_PATTERN)) {
    const written = match[1] ?? "";
    const startIndex = match.index + match[0].length - written.length;
    spans.push(employerSpan(text, startIndex, written, [written, "a company"]));
  }
  for (const match of text.matchAll(FAMILY_FIRM_PATTERN)) {
    const leadingWords = /^(?:(?:At|The|My|Our|In|From|For|I) )+/.exec(match[0])?.[0].length ?? 0;
    const written = match[0].slice(leadingWords);
    spans.push(employerSpan(text, match.index + leadingWords, written, [written, "a company"]));
  }
  for (const match of text.matchAll(CHILDRENS_HOSPITAL_PATTERN)) {
    const written = match[1] ?? "";
    const startIndex = match.index + match[0].length - written.length;
    spans.push(employerSpan(text, startIndex, written, [written, "a children's hospital"]));
  }
  for (const match of text.matchAll(COUNCIL_PATTERN)) {
    const leadingWords = /^(?:(?:At|The|My|Our|In|From|For|I) )+/.exec(match[0])?.[0].length ?? 0;
    const written = match[0].slice(leadingWords);
    if (/^\p{Lu}\p{L}+ Council$/u.test(written)) continue;
    spans.push(
      employerSpan(text, match.index + leadingWords, written, [written, "a local council"]),
    );
  }
  for (const match of text.matchAll(OFFICE_PATTERN)) {
    const town = match[1] ?? "";
    if (!isNotedCity(town)) continue;
    const endIndex = match.index + match[0].length - " office".length;
    spans.push({
      startIndex: endIndex - town.length - 1,
      endIndex,
      category: "place",
      kind: "generalised",
      ladder: [` ${town}`, ""],
    });
  }
  for (const match of text.matchAll(WORKPLACE_BY_PHRASE_PATTERN)) {
    const written = match[1] ?? "";
    const firstWord = written.split(" ")[0] ?? "";
    if (NOT_A_NAME_WORD.test(firstWord) || NOT_A_COMPANY.test(firstWord)) continue;
    if (isPlainFirstName(firstWord) || SECTOR_BY_NAME.has(written)) continue;
    const startIndex = match.index + match[0].length - written.length;
    spans.push(employerSpan(text, startIndex, written, [written, "a company"]));
  }
  for (const match of text.matchAll(WORKPLACE_BY_OTHER_PHRASE_PATTERN)) {
    const written = match[1] ?? "";
    const firstWord = written.split(" ")[0] ?? "";
    if (NOT_A_NAME_WORD.test(firstWord) || NOT_A_COMPANY.test(firstWord)) continue;
    if (isPlainFirstName(firstWord) || isAPlaceName(written)) continue;
    const startIndex = match.index + match[0].length - written.length;
    const ladder = employerLadder(written, SECTOR_BY_NAME.get(written) ?? null);
    const isInEnglish = /\b(?:from|by|at|for|with) $/.test(text.slice(0, startIndex).slice(-6));
    spans.push(
      employerSpan(text, startIndex, written, isInEnglish ? ladder : [written, "[company]"]),
    );
  }
  for (const match of text.matchAll(LOWER_CASE_EMPLOYER_PATTERN)) {
    const isAWorkplace = LOWER_CASE_WORKPLACE_BEFORE.test(textJustBefore(text, match.index, 30));
    const endsTheClause =
      /^(?:\s*(?:[.,;!?)\n]|$)|\s+(?:and|but|as|in|for|since|so|full|part|yesterday|today|last|this)\b)/.test(
        textJustAfter(text, match.index + match[0].length, 8),
      );
    if (!isAWorkplace || !endsTheClause) continue;
    const sector = SECTOR_BY_LOWER_CASE_NAME.get(match[0]) ?? null;
    spans.push(employerSpan(text, match.index, match[0], employerLadder(match[0], sector)));
  }
  for (const match of text.matchAll(NAMED_BUSINESS_PATTERN)) {
    const written = match[1] ?? "";
    const startIndex = match.index + match[0].length - written.length;
    spans.push({
      startIndex,
      endIndex: startIndex + written.length,
      category: "employer",
      kind: "generalised",
      ladder: [written, "[business name]"],
    });
  }
  for (const match of text.matchAll(COMPANY_SUFFIX_PATTERN)) {
    const leadingWords = /^(?:(?:At|For|With|The|My|Our|I|We)\s+)+/.exec(match[0]);
    const startIndex = match.index + (leadingWords?.[0].length ?? 0);
    const written = text.slice(startIndex, match.index + match[0].length);
    spans.push(employerSpan(text, startIndex, written, employerLadder(written, null)));
  }
  return spans;
}

/** Whether a name is a region's, a country's or a well-known city's. */
function isAPlaceName(name: string): boolean {
  return regionAndCountryNames().has(name.toLowerCase()) || isNotedCity(name);
}

/** Find the schools named only by what is said of them: "she studies nursing at Marquette". */
function detectSchoolsByPhrase(text: string): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  for (const match of text.matchAll(SCHOOL_BY_PHRASE_PATTERN)) {
    const written = match[1] ?? "";
    const firstWord = written.split(" ")[0] ?? "";
    const isSureOfASchool = /^(?:stud|enrolled|graduated|freshman|sophomore|degree|PhD)/.test(
      match[0],
    );
    const isAStateSchool = /^\p{Lu}\p{L}+ State$/u.test(written);
    if (!isSureOfASchool && !isAStateSchool && !SCHOOL_LIFE.test(text.replace(match[0], "")))
      continue;
    const isSomewhereElse =
      SECTOR_BY_NAME.has(written) ||
      SECTOR_BY_NAME.has(firstWord) ||
      NOT_A_SCHOOL_TO_GO_TO.test(written);
    if (!isSureOfASchool && isSomewhereElse) continue;
    if (NOT_A_NAME_WORD.test(firstWord) || NOT_A_COMPANY.test(firstWord)) continue;
    if (SCHOOL_KEYWORDS.test(firstWord) || /^(?:Church|College|Mass|Bed)$/.test(firstWord))
      continue;
    if (!isAStateSchool && isPlainFirstName(firstWord)) continue;
    if (isAPlaceName(written)) continue;
    const startIndex = match.index + match[0].length - written.length;
    spans.push({
      startIndex,
      endIndex: startIndex + written.length,
      category: "school",
      kind: "generalised",
      ladder: [written, isAStateSchool ? "a university" : "a school"],
    });
  }
  return spans;
}

/** Find the schools and employers in a text. */
export function detectOrganisations(text: string): DetectedSpan[] {
  const tokens = wordTokensOf(text);
  return [
    ...detectWrittenOutSchools(text, tokens),
    ...detectSchoolsWithoutTheWord(text),
    ...detectShortNamedSchools(text),
    ...detectLowerCaseSchools(text),
    ...detectSchoolsByPhrase(text),
    ...detectEmployers(text),
  ];
}
