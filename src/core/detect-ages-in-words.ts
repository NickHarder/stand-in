/**
 * Ages written out, "seven years old", "I'm forty-two", and ages beside a sex, "male, 41", each
 * generalised as an age in digits is.
 */
import { ageAdjective, ageBand, pronounForAgeOf, statedAgeSpan } from "./detect-ages-and-dates.ts";
import { indefiniteArticleFor, textJustBefore } from "./text-tools.ts";
import type { DetectedSpan } from "./types.ts";

/** The numbers with a word of their own, in order from zero. */
const SMALL_NUMBERS =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );

/** The tens, in order from twenty. */
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");

/** A number from one to ninety-nine in words. */
const NUMBER = `(?:${TENS.join("|")})(?:[- ](?:${SMALL_NUMBERS.slice(1, 10).join("|")}))?|${SMALL_NUMBERS.slice(1).reverse().join("|")}`;

/** What stands after an age that ends its clause. */
const AFTER = "(?=\\s*(?:[.,;!?)\\n]|$)|\\s+(?:and|but|with|so|now|today|on)\\b)";

/** "seven years old". */
const YEARS_OLD_PATTERN = new RegExp(`\\b(an?\\s+)?(${NUMBER})[- ]years?[- ]old\\b`, "gi");

/** "I'm forty-two and". */
const SPEAKER_PATTERN = new RegExp(
  `\\b(?:I['’]?m|I am|I just turned|I turned|I['’]ll be)\\s+(${NUMBER})${AFTER}`,
  "gi",
);

/** "My mother is eighty-one", "my son just turned six", "she's forty". */
const SOMEONE_PATTERN = new RegExp(
  `\\b(?:((?:my|our|his|her)\\s+(?:[a-z-]+\\s+)?(?:son|daughter|kid|child|boy|girl|baby|brother|sister|twins|nephew|niece|grandson|granddaughter|mom|mum|mother|dad|father|wife|husband|partner|grandma|grandpa|grandmother|grandfather|aunt|uncle)(?:\\s+[A-Z]\\p{L}+)?)\\s+(?:is|was|just turned|turned|turns)|(she|he)(?:['’]s|\\s+is|\\s+just turned|\\s+turned))\\s+(${NUMBER})${AFTER}`,
  "giu",
);

/** "male, 41", "F, 33", "Female 29" at the start of a line or after a comma. */
const SEX_AND_AGE_PATTERN =
  /(?:^|\n|[,(] ?)[ \t]*(?:male|female|man|woman|M|F|m|f)(?:, ?| )(\d{2})(?=\s*(?:[,.;)\n]|$)|\s+(?:and|with)\b)/gi;

/** Before an age that is nobody's: "explain it to a five year old", "as if I were six years old". */
const IMAGINED_READER = /\b(?:explain|as if|as though|imagine|pretend|like)\b[^.!?\n]*$/i;

/** The number that words write. */
function numberOf(written: string): number {
  const [first = "", second = ""] = written.toLowerCase().split(/[- ]/);
  const tens = TENS.indexOf(first);
  if (tens === -1) return SMALL_NUMBERS.indexOf(first);
  return (tens + 2) * 10 + Math.max(0, SMALL_NUMBERS.indexOf(second));
}

/** Whether a number in words is a likely age of the person writing; "I'm one", "I'm ten" are not. */
function isAWritersAge(age: number): boolean {
  return age >= 13;
}

/** Find the ages in words, and those beside a sex. */
export function detectAgesInWords(text: string): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  const add = (match: RegExpExecArray, writtenAge: string, who: string): void => {
    spans.push(statedAgeSpan(match, writtenAge, pronounForAgeOf(who), numberOf(writtenAge)));
  };
  for (const match of text.matchAll(YEARS_OLD_PATTERN)) {
    if (IMAGINED_READER.test(textJustBefore(text, match.index, 100))) continue;
    const article = match[1] ?? "";
    const age = numberOf(match[2] ?? "");
    if (article !== "" || /-old$/i.test(match[0])) {
      const rungs = ([1, 2] as const).map((rung) => {
        const adjective = ageAdjective(age, rung);
        return article === "" ? adjective : `${indefiniteArticleFor(adjective)} ${adjective}`;
      });
      spans.push(ageSpan(match.index, match[0], rungs));
      continue;
    }
    const pronoun = pronounForAgeOf(textJustBefore(text, match.index, 40));
    const before = age < 13 ? "" : `in ${pronoun} `;
    const after = age < 13 ? " years old" : "";
    spans.push(
      ageSpan(match.index, match[0], [
        `${before}${ageBand(age, 1)}${after}`,
        `${before}${ageBand(age, 2)}${after}`,
        ageBand(age, 3),
      ]),
    );
  }
  for (const match of text.matchAll(SPEAKER_PATTERN)) {
    const written = match[1] ?? "";
    if (isAWritersAge(numberOf(written))) add(match, written, "I");
  }
  for (const match of text.matchAll(SOMEONE_PATTERN)) {
    add(match, match[3] ?? "", match[1] ?? match[2] ?? "");
  }
  for (const match of text.matchAll(SEX_AND_AGE_PATTERN)) {
    const written = match[1] ?? "";
    const age = Number(written);
    if (age < 13) continue;
    spans.push(
      ageSpan(match.index + match[0].length - 2, written, [ageBand(age, 1), ageBand(age, 2)]),
    );
  }
  return spans;
}

/** An age's span with its rungs after the text as written. */
function ageSpan(startIndex: number, written: string, rungs: readonly string[]): DetectedSpan {
  return {
    startIndex,
    endIndex: startIndex + written.length,
    category: "age",
    kind: "generalised",
    ladder: [written, ...rungs],
  };
}
