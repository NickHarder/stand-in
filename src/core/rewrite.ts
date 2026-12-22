/**
 * The rewriter: it runs every detector over a paste, keeps one change per stretch of text, picks
 * each change's rung, and writes the text with the changes made.
 *
 * Its two rules beyond the detectors, from the plan:
 *
 * - The combination rule. Three or more kinds of self-disclosed detail together (school, employer,
 *   place, year or date, age, role, a telling activity) can point to one person even when each is
 *   common. At three, the most identifying present (school, then place, then year or date, then
 *   employer) goes a rung higher; at five, the two most identifying do.
 * - What the question is about stays. A place or date in the sentence that asks the question
 *   ("what can I do near Troy this weekend?") is left as written, and offered as a change the
 *   person can turn on.
 */
import { type CustomTerm, detectCustomTerms } from "./custom-terms.ts";
import { detectAges, detectDates, isOwnBirthDate } from "./detect-ages-and-dates.ts";
import { detectAgesInWords } from "./detect-ages-in-words.ts";
import { detectIdentifiers } from "./detect-identifiers.ts";
import { detectNames, isWellKnownName } from "./detect-names.ts";
import { detectNumberedIds } from "./detect-numbered-ids.ts";
import { detectOrganisations } from "./detect-organisations.ts";
import { detectPlaces, placeRoleAt } from "./detect-places.ts";
import { StandInVault } from "./stand-ins.ts";
import { isInQuestion, TextMask } from "./text-tools.ts";
import {
  type Change,
  type DetailCategory,
  type DetailGroup,
  type DetectedSpan,
  GROUP_OF_CATEGORY,
} from "./types.ts";

/** Which detector's span wins where two overlap: higher first. */
const CATEGORY_PRIORITY: Readonly<Record<DetailCategory, number>> = {
  custom: 110,
  email: 100,
  "secret-key": 101,
  "card-number": 98,
  "bank-account": 97,
  "government-id": 96,
  "ip-address": 95,
  "health-id": 96,
  "crypto-wallet": 97,
  "device-id": 95,
  "profile-link": 92,
  phone: 90,
  "street-address": 85,
  postcode: 84,
  date: 80,
  school: 75,
  employer: 70,
  place: 60,
  name: 55,
  age: 50,
  year: 40,
};

/** The kinds of detail left as written in the sentence that asks the question. */
const KEPT_IN_THE_QUESTION: ReadonlySet<DetailCategory> = new Set([
  "place",
  "date",
  "year",
  "employer",
  "school",
]);

/**
 * In code (a fenced block, an inline span in backticks, or a line that reads as code), only hard
 * identifiers are changed: a key or an email in a config is still a secret, but a date in a query
 * or a name in a variable is part of the code.
 */
const CHANGED_IN_CODE: ReadonlySet<DetailCategory> = new Set([
  "custom",
  "email",
  "secret-key",
  "card-number",
  "government-id",
  "bank-account",
  "health-id",
  "crypto-wallet",
  "phone",
  "profile-link",
]);

/**
 * A line that reads as code: a statement ending in a semicolon or a brace, an arrow, SQL in capitals,
 * a definition, an import, a condition in brackets, a quoted value given to a name. A line of prose
 * that only starts with "for", "let" or "if" is not one.
 */
const CODE_LINE_PATTERN =
  /(?:;\s*$|[{}]\s*$|=>|^\s*(?:SELECT|INSERT INTO|UPDATE|DELETE FROM|CREATE|ALTER|FROM|WHERE)\s+[\w*"`(]|\b(?:SELECT|INSERT INTO|UPDATE)\b.*\b(?:FROM|SET|VALUES|WHERE)\b|^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:const|let|var)\s+[\w${[].*=|^\s*(?:def|function|class)\s+\w+\s*[({:<]|^\s*(?:from\s+[\w.]+\s+)?import\s+[\w{*("']|^\s*(?:if|for|while)\s*\(|^\s*[\w.-]+\s*[:=]\s*["'])/;

/** The stretches of a text that are code, as start and end indexes. */
export function codeRangesOf(text: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  for (const match of text.matchAll(/```[\s\S]*?(?:```|$)|`[^`\n]+`/g)) {
    ranges.push({ start: match.index, end: match.index + match[0].length });
  }
  let lineStart = 0;
  for (const line of text.split("\n")) {
    if (CODE_LINE_PATTERN.test(line)) {
      ranges.push({ start: lineStart, end: lineStart + line.length });
    }
    lineStart += line.length + 1;
  }
  return ranges;
}

/** A role the writer gives themselves: "I'm a law student", "I work as a nurse". */
const ROLE_PATTERN =
  /\b(?:I'?m|I am|I work as|working as|as)\s+(?:a|an)\s+(?:[a-z-]+\s+){0,2}(?:student|engineer|nurse|teacher|doctor|physician|lawyer|attorney|developer|programmer|designer|manager|analyst|accountant|consultant|scientist|researcher|professor|lecturer|pharmacist|therapist|paralegal|architect|writer|journalist|chef|pilot|officer|soldier|veteran|firefighter|electrician|plumber|mechanic|founder|intern|resident|surgeon|dentist|veterinarian|librarian|social worker|pastor|priest|mom|dad|parent)\b/i;

/** A telling activity: "writing a book", "training for a marathon". */
const ACTIVITY_PATTERN =
  /\b(?:writing a (?:book|novel|memoir|thesis|dissertation)|training for (?:a|the) |starting a (?:company|business|podcast|channel)|running a (?:company|business|podcast|channel|bakery|shop)|pregnant|expecting a baby|getting married|engaged to|recently divorced|recently retired)/i;

/** The kinds of self-disclosed detail the combination rule counts, by category. */
const PROFILE_KIND_OF_CATEGORY: Partial<Record<DetailCategory, string>> = {
  school: "school",
  employer: "employer",
  place: "place",
  "street-address": "place",
  date: "time",
  year: "time",
  age: "age",
};

/** The order in which the combination rule raises details: most identifying first. */
const RAISE_ORDER: readonly DetailCategory[] = ["school", "place", "year", "date", "employer"];

/** Above this many kinds of detail, one more is raised. */
const COMBINATION_FIRST_THRESHOLD = 3;

/** At this many kinds, two are raised. */
const COMBINATION_SECOND_THRESHOLD = 5;

/** The note on a change the combination rule raised. */
export const COMBINATION_NOTE = "Raised a step: these details together could point to you.";

/** The note on a change left as written because the question is about it. */
export const QUESTION_NOTE = "Kept: your question seems to be about this.";

/** The note on a public figure's or a character's name, left as written. */
export const PUBLIC_NAME_NOTE = "Kept: a well-known name.";

/**
 * Whether a detail is what the text asks about: in the sentence that asks, or, for a place, in a
 * sentence about travel. The writer's own home never is, even inside a question.
 */
function isWhatTheQuestionIsAbout(text: string, span: DetectedSpan): boolean {
  if (span.category === "date" && isOwnBirthDate(text, span.startIndex)) return false;
  if (span.category !== "place") return isInQuestion(text, span.startIndex);
  const role = placeRoleAt(text, span);
  return role !== "own-home" && (role === "subject" || isInQuestion(text, span.startIndex));
}

/** Whether a span opens a sentence with a capital, so what it becomes needs one too. */
function opensSentence(text: string, span: DetectedSpan): boolean {
  return (
    span.kind === "generalised" &&
    /^\p{Lu}/u.test(text.slice(span.startIndex, span.endIndex)) &&
    /(?:^|[.!?]\s+|\n\s*)$/.test(text.slice(Math.max(0, span.startIndex - 4), span.startIndex))
  );
}

/** A ladder with each rung's first letter a capital. */
function inSentenceCase(ladder: readonly string[]): string[] {
  return ladder.map((rung) => rung.charAt(0).toUpperCase() + rung.slice(1));
}

/** What the rewriter needs besides the text. */
export interface RewriteOptions {
  /** The groups of detail the person has turned off in the settings. */
  readonly groupsTurnedOff?: ReadonlySet<DetailGroup>;
  /** The tab's vault, so a person keeps one stand-in across pastes. */
  readonly vault?: StandInVault;
  /** The person's own list of words to always hide. */
  readonly customTerms?: readonly CustomTerm[];
}

/** Keep one span per stretch of text: the higher priority, then the longer. */
function withoutOverlaps(spans: readonly DetectedSpan[], textLength: number): DetectedSpan[] {
  const ranked = [...spans].sort(
    (first, second) =>
      CATEGORY_PRIORITY[second.category] - CATEGORY_PRIORITY[first.category] ||
      second.endIndex - second.startIndex - (first.endIndex - first.startIndex) ||
      first.startIndex - second.startIndex,
  );
  const kept: DetectedSpan[] = [];
  const taken = new TextMask(textLength);
  for (const span of ranked) {
    if (span.endIndex > span.startIndex && !taken.overlaps(span)) {
      kept.push(span);
      taken.add(span);
    }
  }
  return kept.sort((first, second) => first.startIndex - second.startIndex);
}

/** How many kinds of self-disclosed detail a text holds, the changes' and the role's. */
export function profileKindCount(text: string, spans: readonly DetectedSpan[]): number {
  const kinds = new Set<string>();
  for (const span of spans) {
    const kind = PROFILE_KIND_OF_CATEGORY[span.category];
    if (kind) {
      kinds.add(kind);
    }
  }
  if (ROLE_PATTERN.test(text)) {
    kinds.add("role");
  }
  if (ACTIVITY_PATTERN.test(text)) {
    kinds.add("activity");
  }
  return kinds.size;
}

/** An email at the domains kept for examples, or a phone in the 555-0100 to 555-0199 range. */
const STAND_IN_SHAPE_PATTERN =
  /^(?:[\w.+-]+@example\.(?:com|org|net)|\(?555\)?[\s.-]*555[\s.-]*01\d\d)$/i;

/**
 * Whether a span's text is a stand-in already: one this tab's vault gave out, or one in the
 * shapes stand-ins take. A message checked again before it is sent keeps its stand-ins.
 */
export function isAlreadyAStandIn(written: string, vault: StandInVault): boolean {
  return vault.isStandIn(written) || STAND_IN_SHAPE_PATTERN.test(written.trim());
}

/** Find the changes for a paste, each at its chosen rung. */
export function findChanges(text: string, options: RewriteOptions = {}): Change[] {
  const vault = options.vault ?? new StandInVault();
  const groupsTurnedOff = options.groupsTurnedOff ?? new Set<DetailGroup>();
  vault.avoidWordsOf(text);
  const spansBeforeNames = withoutOverlaps(
    [
      ...detectCustomTerms(text, options.customTerms ?? [], vault),
      ...detectIdentifiers(text, vault),
      ...detectNumberedIds(text, vault),
      ...detectDates(text),
      ...detectAges(text),
      ...detectAgesInWords(text),
      ...detectOrganisations(text),
      ...detectPlaces(text),
    ],
    text.length,
  );
  const claimedBeforeNames = spansBeforeNames.filter(
    (span) => CATEGORY_PRIORITY[span.category] > CATEGORY_PRIORITY.name,
  );
  const allSpans = [...spansBeforeNames, ...detectNames(text, vault, claimedBeforeNames)];
  const code = new TextMask(
    text.length,
    codeRangesOf(text).map(({ start, end }) => ({ startIndex: start, endIndex: end })),
  );
  const spans = withoutOverlaps(allSpans, text.length).filter(
    (span) =>
      !groupsTurnedOff.has(GROUP_OF_CATEGORY[span.category]) &&
      !isAlreadyAStandIn(text.slice(span.startIndex, span.endIndex), vault) &&
      (CHANGED_IN_CODE.has(span.category) || !code.overlaps(span)),
  );
  const kindCount = profileKindCount(text, spans);
  const raiseCount =
    kindCount >= COMBINATION_SECOND_THRESHOLD
      ? 2
      : kindCount >= COMBINATION_FIRST_THRESHOLD
        ? 1
        : 0;
  const raisedCategories = RAISE_ORDER.filter((category) =>
    spans.some((span) => span.category === category && span.ladder.length > 2),
  ).slice(0, raiseCount);
  const raisedSpans = new Set(spans.filter((span) => raisedCategories.includes(span.category)));
  return spans.map((span, position) => {
    const keptForTheQuestion =
      KEPT_IN_THE_QUESTION.has(span.category) && isWhatTheQuestionIsAbout(text, span);
    const isPublicName = span.category === "name" && isWellKnownName(text, span);
    const isRaised = raisedSpans.has(span);
    const onLevel = isRaised ? Math.min(2, span.ladder.length - 1) : 1;
    const level = keptForTheQuestion || isPublicName ? 0 : onLevel;
    const note = keptForTheQuestion
      ? QUESTION_NOTE
      : isPublicName
        ? PUBLIC_NAME_NOTE
        : isRaised
          ? COMBINATION_NOTE
          : "";
    return {
      changeId: position,
      startIndex: span.startIndex,
      endIndex: span.endIndex,
      original: text.slice(span.startIndex, span.endIndex),
      category: span.category,
      kind: span.kind,
      ladder: opensSentence(text, span) ? inSentenceCase(span.ladder) : span.ladder,
      level,
      onLevel,
      note,
    };
  });
}

/**
 * Write a text with its changes made at their rungs; a change at rung 0 leaves its span. Where a
 * detail is left out whole, the space it leaves doubled is closed; no other space is touched.
 */
export function applyChanges(text: string, changes: readonly Change[]): string {
  const ordered = [...changes].sort((first, second) => first.startIndex - second.startIndex);
  let rewritten = "";
  let copiedUpTo = 0;
  for (const change of ordered) {
    rewritten += text.slice(copiedUpTo, change.startIndex);
    const replacement = change.ladder[change.level] ?? change.original;
    rewritten += replacement;
    copiedUpTo = change.endIndex;
    if (replacement === "" && /(?:^|\s)$/.test(rewritten) && text.charAt(copiedUpTo) === " ") {
      copiedUpTo += 1;
    }
  }
  return rewritten + text.slice(copiedUpTo);
}

/** Whether any change of a list is made (at a rung above 0). */
export function anyChangeMade(changes: readonly Change[]): boolean {
  return changes.some((change) => change.level > 0);
}
