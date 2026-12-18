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

/** Words in the text that say what kind of school a university is, for the person writing. */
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
  if (/Elementary School|Primary School/i.test(written)) return "primary school";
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
  fullText: string,
): string[] {
  const fieldKind =
    writtenKind === "university"
      ? FIELD_CUES.find((cue) => cue.pattern.test(fullText))?.schoolKind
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
      } else if (!isCommaGap && SCHOOL_JOINERS.test(next.text) && tokens[last + 2]?.isCapitalised) {
        last += 2;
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
      ladder: schoolLadder(written, schoolKindOf(written), isTopTier, text),
    });
    consumedUpTo = lastToken.endIndex;
  });
  return spans;
}

/** Escape a string for a regular expression. */
function escapedForPattern(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Find the schools known by a short name. */
function detectShortNamedSchools(text: string): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  for (const school of KNOWN_SCHOOLS) {
    for (const name of school.names) {
      const pattern = new RegExp(
        `(?<![\\p{L}])${escapedForPattern(name)}(?:\\s+(?:Law School|Business School|Medical School|Law|Med|Business|Medicine))?(?![\\p{L}])`,
        "gu",
      );
      for (const match of text.matchAll(pattern)) {
        const before = textJustBefore(text, match.index, 30);
        if (
          school.needsSchoolContext &&
          !SCHOOL_CUE.test(before) &&
          !/\s(?:Law School|Business School|Medical School)$/.test(match[0])
        ) {
          continue;
        }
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
          ladder: schoolLadder(match[0], writtenKind, school.isTopTier, text),
        });
      }
    }
  }
  return spans;
}

/** Words near an employer's name that say the text is about work. */
const WORK_CUE =
  /\b(?:work|works|worked|working|job|jobs|employ\w*|intern\w*|join\w*|offer|hired|career|position|role|engineer|manager|analyst|developer|designer|consultant|nurse|lawyer|associate|accountant|team|boss|colleague|coworker|co-worker|salary|promotion|recruiter|interview\w*|quit|laid off|layoffs?|onboarding|contract|staff|employee)\b/i;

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

/** Find the employers in a text, where it is about work. */
function detectEmployers(text: string): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  const talksAboutWork = (index: number, length: number): boolean =>
    WORK_CUE.test(textJustBefore(text, index, 60)) ||
    WORK_CUE.test(textJustAfter(text, index + length, 40));
  for (const employer of KNOWN_EMPLOYERS) {
    for (const name of employer.names) {
      const pattern = new RegExp(`(?<![\\p{L}&])${escapedForPattern(name)}(?![\\p{L}&])`, "gu");
      for (const match of text.matchAll(pattern)) {
        if (!talksAboutWork(match.index, match[0].length)) {
          continue;
        }
        spans.push({
          startIndex: match.index,
          endIndex: match.index + match[0].length,
          category: "employer",
          kind: "generalised",
          ladder: employerLadder(match[0], employer.sector),
        });
      }
    }
  }
  for (const match of text.matchAll(COMPANY_SUFFIX_PATTERN)) {
    const leadingWords = /^(?:(?:At|For|With|The|My|Our|I|We)\s+)+/.exec(match[0]);
    const startIndex = match.index + (leadingWords?.[0].length ?? 0);
    const written = text.slice(startIndex, match.index + match[0].length);
    spans.push({
      startIndex,
      endIndex: match.index + match[0].length,
      category: "employer",
      kind: "generalised",
      ladder: employerLadder(written, null),
    });
  }
  return spans;
}

/** Find the schools and employers in a text. */
export function detectOrganisations(text: string): DetectedSpan[] {
  const tokens = wordTokensOf(text);
  return [
    ...detectWrittenOutSchools(text, tokens),
    ...detectShortNamedSchools(text),
    ...detectEmployers(text),
  ];
}
