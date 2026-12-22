/**
 * Ages, dates and years, generalised into bands: 34 becomes "early 30s", 14 March 1987 becomes
 * "March 1987" (or "the late 1980s" for a birth date), 2028 after "graduating in" becomes "the
 * late 2020s".
 */
import { indefiniteArticleFor, textJustAfter, textJustBefore } from "./text-tools.ts";
import type { DetectedSpan } from "./types.ts";

/**
 * "early", "mid" or "late" for the last digit of an age or year: 0 to 4 early, 5 and 6 mid, 7 to 9
 * late, so 34 reads "early 30s" as the plan has it.
 */
function partOfDecade(lastDigit: number): "early" | "mid" | "late" {
  return lastDigit <= 4 ? "early" : lastDigit <= 6 ? "mid" : "late";
}

/** An age in words at a rung: 1 the five-year band, 2 the decade, 3 the stage of life. */
export function ageBand(age: number, rung: 1 | 2 | 3): string {
  if (age < 13) {
    const childBand = age < 5 ? "under 5" : age < 10 ? "5 to 9" : "10 to 12";
    return rung === 1 ? childBand : rung === 2 ? "under 13" : "a child";
  }
  if (age < 20) {
    const teenBand = age <= 15 ? "early teens" : "late teens";
    return rung === 1 ? teenBand : rung === 2 ? "teens" : "a teenager";
  }
  const decade = Math.floor(age / 10) * 10;
  if (rung === 1) {
    return `${partOfDecade(age % 10)} ${decade}s`;
  }
  if (rung === 2) {
    return `${decade}s`;
  }
  return age < 40 ? "a young adult" : age < 65 ? "middle-aged" : "an older adult";
}

/** Units that mean a number after "I'm" is not an age. */
const NOT_AN_AGE_AFTER =
  /^\s*(?:%|percent|dollars|euros|pounds|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|lbs?|kg|cm|mm|inches|in\b|feet|ft|miles?|km|times|x\b|k\b|points?|pages?|people|stone\b|am\b|pm\b|out of|th\b|st\b|nd\b|rd\b|:|\.\d|,\d|\/)/i;

/** An age phrased about oneself: "I'm 34", "I am 34 years old", "I just turned 34". */
const AGE_OF_SPEAKER_PATTERN =
  /\b(I'?m|I am|I just turned|I turned|I'll be|I will be)\s+(\d{1,2})(\s*(?:years?|yrs?)\s*old|\s*y\.?o\.?\b)?/gi;

/** "34 years old" about anyone: "my mom is 67 years old". */
const YEARS_OLD_PATTERN = /\b(\d{1,2})\s*(?:years?|yrs?)\s*old\b/gi;

/** "my wife is 32", "she's 8", "my dad turned 70". */
const AGE_OF_FAMILY_PATTERN =
  /\b([Mm]y|[Oo]ur|[Hh]is|[Hh]er)\s+((?:[a-z-]+\s+){0,2}?[a-z-]+)(?:\s+[A-Z][\p{L}'’-]+)?,?\s+(is|was|turned|just turned|turns|is turning)\s+(\d{1,2})(?=\s*(?:[.,;!?)]|$|and\b|but\b|with\b|so\b|now\b))/gmu;

/** "she's 32", "he is 8,": an age, or a number too bare to be anything else. */
const AGE_OF_SOMEONE_PATTERN =
  /\b(she|he)(['’]?s|\s+is|\s+was|\s+just turned|\s+turned)\s+(\d{1,2})(?=\s*(?:[.,;!?)]|$|and\b|but\b|with\b|so\b|now\b|i['’]?m\b))/gim;

/** "a 34-year-old nurse". */
const YEAR_OLD_ADJECTIVE_PATTERN = /\b(an?\s+)?(\d{1,2})[-\s](?:years?|yrs?)[-\s]old\b/gi;

/** "34F", "16 M", "(29f)". */
const AGE_AND_SEX_PATTERN = /(?<![\p{L}\d_$£€.,])(\d{2})\s?([FMfm])(?![\p{L}\d_'’²³/])/gu;

/** What follows a number of metres, minutes or millions: "18m long", "30m ago", "15m views". */
const MEASURE_AFTER =
  /^\s*(?:long|wide|high|tall|deep|thick|away|apart|from|ago|above|below|radius|diameter|dash|sprint|pool|race|run|swim|hurdles|views|users|people|followers|dollars|euros|pounds|of|in|by|x|×|to|per|de|di|von|lang|breit|hoch)\b/i;

/** What stands before "34 m" where it is a person's age and not a length. */
const PERSON_BEFORE_SPACED_AGE =
  /(?:^|\n|\(|\b(?:I['’]?m|I am|me|son|brother|husband|boyfriend|partner|dad|father),?)\s*$/i;

/** Whether "18 m" at a match is a length, a time or a sum and not somebody's age and sex. */
function isAMeasure(text: string, match: RegExpExecArray): boolean {
  if (match[2] !== "m") return false;
  if (MEASURE_AFTER.test(textJustAfter(text, match.index + match[0].length, 14))) return true;
  return (
    /\s/.test(match[0]) && !PERSON_BEFORE_SPACED_AGE.test(textJustBefore(text, match.index, 14))
  );
}

/** "(m24)", "(f23)": an age after the letter, in brackets. */
const SEX_THEN_AGE_PATTERN = /(?<=\([FMfm]\s?)(\d{2})(?=\))/g;

/** "the kids are 4 and 9". */
const CHILDREN_ARE_AGES_PATTERN =
  /\b(?:kids|children|sons|daughters|boys|girls|twins|grandkids) are (\d{1,2})(?:,? (?:and|&) (\d{1,2}))?(?=\s*(?:[.,;)!?]|$)|\s+(?:and|so|but|now)\b)/gi;

/** "72 F" beside these is a temperature, not a woman's age. */
const TEMPERATURE_WORDS =
  /\b(?:degrees?|celsius|fahrenheit|temperature|temp|oven|bake|fever|thermostat|weather)\b|°/i;

/** "who died at 91". */
const AGE_AT_DEATH_PATTERN =
  /(?<=\b(?:died|passed away|passed|dead)(?: [a-z]+)? at (?:the age of )?)(\d{2,3})(?=\s*(?:[.,;!?)\n]|$)|\s+(?:and|after|from|in|last)\b)/g;

/** An age set off by commas after an introduction: "I'm Sarah Lee, 34, a nurse". */
const AGE_AFTER_INTRODUCTION_PATTERN =
  /\b(?:I'?m|I am|my name is)\s+[^,.\n\d]{1,40},\s*(\d{2})(?=\s*(?:,|\.|$)|\s+(?:and|from|living|with|a|an)\b)/gi;

/** Words for people whose age is often written beside them: "my son (8)", "my mum, 67,". */
const FAMILY_WORD_PATTERN =
  /\b(?:sons?|daughters?|kids?|child(?:ren)?|boys?|girls?|babys?|babies|toddlers?|brothers?|sisters?|siblings?|twins?|nephews?|nieces?|grand(?:son|daughter|child|kid)s?|step(?:son|daughter)s?|mom|mum|mother|dad|father|parents?|wife|husband|partner|grand(?:ma|pa|mother|father))\b/i;

/** How far back, in characters, a family word may stand from the age it introduces. */
const FAMILY_WORD_REACH_CHARACTERS = 60;

/** A bare age in brackets after a word, or between commas: "Diego (8)", "my daughter, 12,". */
const BARE_AGE_PATTERN = /(?<=[A-Za-z])(?:\s*\((\d{1,2})\)|,\s*(\d{1,2})(?=\s*,))/g;

/** Whether a family word stands shortly before a point, in the same sentence. */
function followsAFamilyWord(text: string, index: number): boolean {
  const before = text.slice(Math.max(0, index - FAMILY_WORD_REACH_CHARACTERS), index);
  const sameSentence = before.split(/[.!?\n]/).at(-1) ?? "";
  return FAMILY_WORD_PATTERN.test(sameSentence);
}

/** "age 34", "aged 34", "Age: 34". */
const AGE_LABEL_PATTERN = /\b(age|aged)\s*:?\s*(\d{1,2})\b/gi;

/** An age as a word before a noun at a rung: "early-30s", "30-something"; "teenage"; "5-to-9-year-old". */
export function ageAdjective(age: number, rung: 1 | 2): string {
  if (age < 13) {
    return rung === 1 ? `${ageBand(age, 1).replace(/ /g, "-")}-year-old` : "young";
  }
  if (age < 20) {
    return rung === 1 ? ageBand(age, 1).replace(/ /g, "-") : "teenage";
  }
  const decade = Math.floor(age / 10) * 10;
  return rung === 1 ? ageBand(age, 1).replace(/ /g, "-") : `${decade}-something`;
}

/** The speaker's verb for a rewritten age: "I'm", "I am" or "I'll be", as written. */
function speakerVerbFor(opener: string): string {
  if (/^I am$/i.test(opener)) {
    return opener;
  }
  if (/^I('ll| will) be$/i.test(opener)) {
    return opener;
  }
  if (/^Im$/.test(opener)) {
    return "Im";
  }
  return "I'm";
}

/** Words for a woman or a man just before an age, so "my mom is 67" reads "in her late 60s". */
const WOMAN_WORDS =
  /\b(?:she|mom|mum|mother|wife|sister|daughter|aunt|grandma|grandmother|girlfriend|niece|her|woman|girl|lady)\b/i;

/** As above, for a man. */
const MAN_WORDS =
  /\b(?:he|dad|father|husband|brother|son|uncle|grandpa|grandfather|boyfriend|nephew|him|man|boy|guy)\b/i;

/** "my", "her", "his" or "their" for an age, from the words of its clause before it. */
export function pronounForAgeOf(before: string): string {
  const clause = before.split(/[.;!?,]/).pop() ?? before;
  if (WOMAN_WORDS.test(clause)) return "her";
  if (MAN_WORDS.test(clause)) return "his";
  if (/\b(?:I|I'm|I am)\b/.test(clause)) return "my";
  return "their";
}

/** The span of an age at the end of "my wife is 32": the number alone, "in her early 30s". */
export function statedAgeSpan(
  match: RegExpExecArray,
  writtenAge: string,
  pronoun: string,
  age = Number(writtenAge),
): DetectedSpan {
  const endIndex = match.index + match[0].length;
  const ladder = ([1, 2, 3] as const).map((rung) => {
    const band = ageBand(age, rung);
    if (rung === 3) return band;
    return age < 13 ? `${band} years old` : `in ${pronoun} ${band}`;
  });
  return {
    startIndex: endIndex - writtenAge.length,
    endIndex,
    category: "age",
    kind: "generalised",
    ladder: [writtenAge, ...ladder],
  };
}

/** "38 yo", "45 y/o". */
const YEARS_OLD_SHORT_PATTERN = /(?<![\w$£€.])(\d{1,2})\s?(?:yo|y\/o|y\.o\.)(?![\w'’])/gi;

/** An age as other languages tell it: "j'ai 45 ans", "ich bin 45 Jahre alt", "tengo 45 años". */
const AGE_IN_OTHER_LANGUAGES_PATTERN =
  /\b(?:j['’]ai|ich bin|tengo|ho|tenho)\s+(\d{1,2})(?=\s+(?:ans|Jahre alt|años|anni|anos)\b)/giu;

/** "two kids, 3 and 7", "twins (Ella and Noah, 6)": ages after the children they belong to. */
const CHILDREN_AGES_PATTERN =
  /\b(?:kids|children|sons|daughters|boys|girls|twins)\b[^.!?\n\d]{0,30}[,(] ?(?:aged? |ages )?(\d{1,2})(?:,? (?:and|&) (\d{1,2}))?(?=\s*(?:[.,;)!?]|$))/gi;

/** A number alone that is an age, as a band: in words, or in digits where the text is not English. */
function bareAgeSpan(startIndex: number, written: string, isInDigits: boolean): DetectedSpan {
  const age = Number(written);
  const fiveYears = Math.floor(age / 5) * 5;
  const tenYears = Math.floor(age / 10) * 10;
  const bands = isInDigits
    ? [`${fiveYears}-${fiveYears + 4}`, `${tenYears}-${tenYears + 9}`]
    : [ageBand(age, 1), ageBand(age, 2)];
  return {
    startIndex,
    endIndex: startIndex + written.length,
    category: "age",
    kind: "generalised",
    ladder: [written, ...bands],
  };
}

/** Find the ages in a text. */
export function detectAges(text: string): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  for (const match of text.matchAll(AGE_OF_SPEAKER_PATTERN)) {
    const opener = match[1] ?? "";
    const age = Number(match[2]);
    const hasYearsOld = Boolean(match[3]);
    const afterNumber = text.slice(match.index + match[0].length);
    if (
      !hasYearsOld &&
      (NOT_AN_AGE_AFTER.test(afterNumber) || /^\s?[FMfm]\b/.test(afterNumber) || age < 10)
    ) {
      continue;
    }
    const verb = speakerVerbFor(opener);
    const ladder = ([1, 2, 3] as const).map((rung) => {
      const band = ageBand(age, rung);
      if (rung === 3) {
        return `${verb} ${band}`;
      }
      return age < 13 ? `${verb} ${band} years old` : `${verb} in my ${band}`;
    });
    spans.push({
      startIndex: match.index,
      endIndex: match.index + match[0].length,
      category: "age",
      kind: "generalised",
      ladder: [match[0], ...ladder],
    });
  }
  for (const match of text.matchAll(YEARS_OLD_PATTERN)) {
    const age = Number(match[1]);
    const before = textJustBefore(text, match.index, 16);
    const isBeforeItsNoun =
      /year\s*old$/i.test(match[0]) &&
      /^ [a-z]/.test(textJustAfter(text, match.index + match[0].length, 2));
    if (isBeforeItsNoun) continue;
    if (/\b(?:I'?m|I am|turned|be)\s*$/i.test(before) || /-$/.test(before)) {
      continue;
    }
    const pronoun = pronounForAgeOf(textJustBefore(text, match.index, 40));
    const ladder = ([1, 2, 3] as const).map((rung) => {
      const band = ageBand(age, rung);
      if (age < 13) {
        return rung === 3 ? band : `${band} years old`;
      }
      return rung === 3 ? band : `in ${pronoun} ${band}`;
    });
    spans.push({
      startIndex: match.index,
      endIndex: match.index + match[0].length,
      category: "age",
      kind: "generalised",
      ladder: [match[0], ...ladder],
    });
  }
  for (const match of text.matchAll(SEX_THEN_AGE_PATTERN)) {
    spans.push(bareAgeSpan(match.index, match[0], true));
  }
  for (const match of text.matchAll(AGE_AT_DEATH_PATTERN)) {
    if (Number(match[0]) <= 110) spans.push(bareAgeSpan(match.index, match[0], true));
  }
  for (const match of text.matchAll(YEARS_OLD_SHORT_PATTERN)) {
    const age = Number(match[1]);
    spans.push({
      startIndex: match.index,
      endIndex: match.index + match[0].length,
      category: "age",
      kind: "generalised",
      ladder: [match[0], ageAdjective(age, 1), ageAdjective(age, 2)],
    });
  }
  for (const match of text.matchAll(AGE_IN_OTHER_LANGUAGES_PATTERN)) {
    const written = match[1] ?? "";
    spans.push(bareAgeSpan(match.index + match[0].length - written.length, written, true));
  }
  for (const match of [
    ...text.matchAll(CHILDREN_AGES_PATTERN),
    ...text.matchAll(CHILDREN_ARE_AGES_PATTERN),
  ]) {
    const last = match[2] ?? "";
    const first = match[1] ?? "";
    const firstIndex = match.index + match[0].search(/\d/);
    spans.push(bareAgeSpan(firstIndex, first, false));
    if (last !== "")
      spans.push(bareAgeSpan(match.index + match[0].length - last.length, last, false));
  }
  for (const match of text.matchAll(AGE_OF_FAMILY_PATTERN)) {
    const relative = match[2] ?? "";
    if (!FAMILY_WORD_PATTERN.test(relative)) continue;
    spans.push(statedAgeSpan(match, match[4] ?? "", pronounForAgeOf(relative)));
  }
  for (const match of text.matchAll(AGE_OF_SOMEONE_PATTERN)) {
    spans.push(statedAgeSpan(match, match[3] ?? "", pronounForAgeOf(match[1] ?? "")));
  }
  for (const match of text.matchAll(YEAR_OLD_ADJECTIVE_PATTERN)) {
    const writtenArticle = match[1] ?? "";
    const age = Number(match[2]);
    const ladder = ([1, 2] as const).map((rung) => {
      const adjective = ageAdjective(age, rung);
      if (writtenArticle === "") {
        return adjective;
      }
      const article = indefiniteArticleFor(adjective);
      const casedArticle = /^A/.test(writtenArticle)
        ? article.charAt(0).toUpperCase() + article.slice(1)
        : article;
      return `${casedArticle} ${adjective}`;
    });
    spans.push({
      startIndex: match.index,
      endIndex: match.index + match[0].length,
      category: "age",
      kind: "generalised",
      ladder: [match[0], ...ladder],
    });
  }
  for (const match of text.matchAll(AGE_AND_SEX_PATTERN)) {
    const age = Number(match[1]);
    const sex = match[2] ?? "";
    if (
      age < 13 ||
      age > 99 ||
      (/f/i.test(sex) && TEMPERATURE_WORDS.test(text)) ||
      isAMeasure(text, match)
    ) {
      continue;
    }
    const ladder = ([1, 2] as const).map((rung) => `${sex}, ${ageBand(age, rung)}`);
    spans.push({
      startIndex: match.index,
      endIndex: match.index + match[0].length,
      category: "age",
      kind: "generalised",
      ladder: [match[0], ...ladder],
    });
  }
  for (const match of text.matchAll(AGE_AFTER_INTRODUCTION_PATTERN)) {
    const written = match[1] ?? "";
    const age = Number(written);
    if (age < 13) {
      continue;
    }
    const startIndex = match.index + match[0].length - written.length;
    spans.push({
      startIndex,
      endIndex: startIndex + written.length,
      category: "age",
      kind: "generalised",
      ladder: [written, ageBand(age, 1), ageBand(age, 2), ageBand(age, 3)],
    });
  }
  for (const match of text.matchAll(BARE_AGE_PATTERN)) {
    const written = match[1] ?? match[2] ?? "";
    if (!followsAFamilyWord(text, match.index)) {
      continue;
    }
    const age = Number(written);
    const startIndex = match.index + match[0].lastIndexOf(written);
    spans.push({
      startIndex,
      endIndex: startIndex + written.length,
      category: "age",
      kind: "generalised",
      ladder: [written, ageBand(age, 1), ageBand(age, 2), ageBand(age, 3)],
    });
  }
  for (const match of text.matchAll(AGE_LABEL_PATTERN)) {
    const label = match[1] ?? "";
    const age = Number(match[2]);
    const ladder = ([1, 2, 3] as const).map(
      (rung) => `${label}${/:/.test(match[0]) ? ":" : ""} ${ageBand(age, rung)}`,
    );
    spans.push({
      startIndex: match.index,
      endIndex: match.index + match[0].length,
      category: "age",
      kind: "generalised",
      ladder: [match[0], ...ladder],
    });
  }
  return spans;
}

/** The months' names, as written in full. */
const MONTH_NAMES = [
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
];

/** A month, written in full or short. */
const MONTH =
  "Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?";

/** The month's full name for a written month. */
function monthNameOf(writtenMonth: string): string {
  const lower = writtenMonth.toLowerCase().slice(0, 3);
  return MONTH_NAMES.find((name) => name.toLowerCase().startsWith(lower)) ?? writtenMonth;
}

/** "the late 1980s" for a year at rung 1, "the 1980s" at rung 2. */
export function yearBand(year: number, rung: 1 | 2): string {
  const decade = Math.floor(year / 10) * 10;
  return rung === 1 ? `the ${partOfDecade(year % 10)} ${decade}s` : `the ${decade}s`;
}

/** Words before a date that make it a birth date. */
const BIRTH_CONTEXT =
  /\b(?:born|birthday|birth date|date of birth|DOB|d\.o\.b\.?)\s*(?:is|was|:)?\s*$/i;

/** Whether a detail is the writer's own birth date: "my DOB is", "I was born on", "DOB:". */
export function isOwnBirthDate(text: string, startIndex: number): boolean {
  return /(?:\bmy\s+(?:birthday|birth date|date of birth|DOB)(?:\s+is|\s*:)?|\bI was born(?: on)?|(?:^|\n)\s*(?:DOB|date of birth)\s*:?)\s*$/i.test(
    textJustBefore(text, startIndex, 30),
  );
}

/** "March 14, 1987", "Mar 14th 1987". */
const MONTH_DAY_YEAR_PATTERN = new RegExp(
  `\\b(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`,
  "g",
);

/** "14 March 1987", "14th of March, 1987". */
const DAY_MONTH_YEAR_PATTERN = new RegExp(
  `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})\\.?,?\\s+(\\d{4})\\b`,
  "g",
);

/** "1987-03-14". */
const ISO_DATE_PATTERN = /\b((?:19|20)\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g;

/** "03/14/1987", "14.03.1987". */
const NUMERIC_DATE_PATTERN = /\b(\d{1,2})[/.](\d{1,2})[/.]((?:19|20)\d\d)\b/g;

/** "March 14th" with no year, after "born on" or "birthday is". */
const MONTH_DAY_PATTERN = new RegExp(
  `\\b(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!,?\\s+\\d{4})`,
  "g",
);

/** Build the span of a full date, its ladder depending on whether it is a birth date. */
function fullDateSpan(
  text: string,
  dateStartIndex: number,
  writtenDate: string,
  monthName: string | null,
  year: number,
): DetectedSpan {
  const onBefore = /\b[Oo]n\s+(?:the\s+)?$/.exec(textJustBefore(text, dateStartIndex, 8));
  const startIndex = dateStartIndex - (onBefore?.[0].length ?? 0);
  const isBirthDate = BIRTH_CONTEXT.test(textJustBefore(text, startIndex, 30));
  const monthAndYear = monthName ? `${monthName} ${year}` : String(year);
  const bands = isBirthDate
    ? [yearBand(year, 1), yearBand(year, 2)]
    : [monthAndYear, yearBand(year, 1), yearBand(year, 2)];
  const preposition = onBefore ? (onBefore[0].startsWith("O") ? "In " : "in ") : "";
  const endIndex = dateStartIndex + writtenDate.length;
  return {
    startIndex,
    endIndex,
    category: "date",
    kind: "generalised",
    ladder: [text.slice(startIndex, endIndex), ...bands.map((band) => `${preposition}${band}`)],
  };
}

/** Words just before a year that make it a fact about the person: "graduating in 2028". */
const YEAR_CONTEXT =
  /\b(?:graduat\w*|grad|class of|born|since|married|moved|started|starting|joined|finished|left|retir\w*|divorced|diagnosed|enrolled|expected|matriculat\w*|leaving|relocated|emigrated|immigrated|hired)\s+(?:(?:here|there|school|college|university|work|home)\s+)?(?:in|on|around|of|back in)?\s*$/i;

/** A year from 1920 to 2049. */
const YEAR_PATTERN = /\b(19[2-9]\d|20[0-4]\d)\b/g;

/** Find the dates and the telling years in a text. */
export function detectDates(text: string): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  for (const match of text.matchAll(MONTH_DAY_YEAR_PATTERN)) {
    spans.push(
      fullDateSpan(text, match.index, match[0], monthNameOf(match[1] ?? ""), Number(match[3])),
    );
  }
  for (const match of text.matchAll(DAY_MONTH_YEAR_PATTERN)) {
    spans.push(
      fullDateSpan(text, match.index, match[0], monthNameOf(match[2] ?? ""), Number(match[3])),
    );
  }
  for (const match of text.matchAll(ISO_DATE_PATTERN)) {
    spans.push(
      fullDateSpan(
        text,
        match.index,
        match[0],
        MONTH_NAMES[Number(match[2]) - 1] ?? null,
        Number(match[1]),
      ),
    );
  }
  for (const match of text.matchAll(NUMERIC_DATE_PATTERN)) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const monthNumber =
      first > 12 && second <= 12 ? second : second > 12 && first <= 12 ? first : null;
    const monthName = monthNumber ? (MONTH_NAMES[monthNumber - 1] ?? null) : null;
    if (first > 31 || second > 31 || (first > 12 && second > 12)) {
      continue;
    }
    spans.push(fullDateSpan(text, match.index, match[0], monthName, Number(match[3])));
  }
  for (const match of text.matchAll(MONTH_DAY_PATTERN)) {
    if (
      !BIRTH_CONTEXT.test(
        textJustBefore(text, match.index, 30).replace(/\s+on\s+(?:the\s+)?$/i, " "),
      )
    ) {
      continue;
    }
    const monthName = monthNameOf(match[1] ?? "");
    spans.push({
      startIndex: match.index,
      endIndex: match.index + match[0].length,
      category: "date",
      kind: "generalised",
      ladder: [match[0], monthName, "the year"],
    });
  }
  for (const match of text.matchAll(YEAR_PATTERN)) {
    if (!YEAR_CONTEXT.test(textJustBefore(text, match.index, 40))) {
      continue;
    }
    if (/^\s*[-/.]\d/.test(textJustAfter(text, match.index + 4, 3))) {
      continue;
    }
    const year = Number(match[1]);
    spans.push({
      startIndex: match.index,
      endIndex: match.index + 4,
      category: "year",
      kind: "generalised",
      ladder: [match[0], yearBand(year, 1), yearBand(year, 2)],
    });
  }
  return spans;
}
