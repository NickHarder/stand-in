/**
 * The person's own list of words to always hide: an unusual name, a nickname, a condition, an
 * employer, a street, anything the rules would not know. The list is kept on this device only, in
 * the extension's local storage; each entry has a kind, which says what it becomes, and may carry
 * its own replacement instead.
 */
import type { StandInVault } from "./stand-ins.ts";
import type { DetectedSpan } from "./types.ts";

/** What a word on the list is, which says what it becomes by default. */
export type CustomTermKind = "name" | "health" | "workplace" | "place" | "other";

/** Every kind, in the order the settings page and the panel offer them. */
export const CUSTOM_TERM_KINDS: readonly CustomTermKind[] = [
  "name",
  "health",
  "workplace",
  "place",
  "other",
];

/** What each kind is called where the person chooses it. */
export const CUSTOM_TERM_KIND_LABELS: Readonly<Record<CustomTermKind, string>> = {
  name: "A name",
  health: "A health condition",
  workplace: "A workplace",
  place: "A place",
  other: "Something else",
};

/** What a word of each kind becomes when it has no replacement of its own (a name gets a stand-in). */
export const CUSTOM_TERM_DEFAULT_REPLACEMENTS: Readonly<
  Record<Exclude<CustomTermKind, "name">, string>
> = {
  health: "a health condition",
  workplace: "my workplace",
  place: "a place",
  other: "[private]",
};

/** One word or phrase on the list. */
export interface CustomTerm {
  readonly text: string;
  readonly kind: CustomTermKind;
  /** What it becomes instead of its kind's default; empty for the default. */
  readonly replacement: string;
}

/** The longest entry kept, in characters. */
export const LONGEST_CUSTOM_TERM = 80;

/** The most entries kept. */
export const MOST_CUSTOM_TERMS = 500;

/** Whether a value is a kind of entry. */
function isCustomTermKind(value: unknown): value is CustomTermKind {
  return typeof value === "string" && (CUSTOM_TERM_KINDS as readonly string[]).includes(value);
}

/** Read a stored list, dropping anything malformed, empty or repeated. */
export function customTermsFrom(stored: unknown): CustomTerm[] {
  if (!Array.isArray(stored)) return [];
  const seen = new Set<string>();
  const terms: CustomTerm[] = [];
  for (const entry of stored) {
    if (typeof entry !== "object" || entry === null) continue;
    const record = entry as Record<string, unknown>;
    const text = typeof record.text === "string" ? record.text.trim() : "";
    const key = text.toLowerCase();
    if (text === "" || text.length > LONGEST_CUSTOM_TERM || seen.has(key)) continue;
    seen.add(key);
    terms.push({
      text,
      kind: isCustomTermKind(record.kind) ? record.kind : "other",
      replacement:
        typeof record.replacement === "string"
          ? record.replacement.trim().slice(0, LONGEST_CUSTOM_TERM)
          : "",
    });
    if (terms.length >= MOST_CUSTOM_TERMS) break;
  }
  return terms;
}

/** A list with one entry added, or put in place of an entry with the same text. */
export function withCustomTerm(terms: readonly CustomTerm[], term: CustomTerm): CustomTerm[] {
  const key = term.text.trim().toLowerCase();
  return customTermsFrom([
    ...terms.filter((each) => each.text.toLowerCase() !== key),
    { ...term, text: term.text.trim() },
  ]);
}

/** A text made safe to put in a regular expression. */
function escapedForPattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The pattern that finds an entry: case aside, as a whole word, its spaces any spaces. */
function patternOf(term: CustomTerm): RegExp {
  const body = term.text.split(/\s+/).map(escapedForPattern).join("\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, "giu");
}

/** What a name on the list becomes: the tab's stand-in for that person. */
function standInForName(written: string, vault: StandInVault): string {
  const words = written.split(/\s+/);
  const firstName = words.length > 1 ? (words[0] ?? "") : written;
  const surname = words.length > 1 ? words.slice(1).join(" ") : "";
  const standIn = vault.standInForPerson(firstName, surname, "n");
  return [standIn.firstName, standIn.surname].filter((part) => part !== "").join(" ");
}

/** Find the entries of the list in a text, longest entries first so a phrase beats its words. */
export function detectCustomTerms(
  text: string,
  terms: readonly CustomTerm[],
  vault: StandInVault,
): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  const longestFirst = [...terms].sort((first, second) => second.text.length - first.text.length);
  for (const term of longestFirst) {
    for (const match of text.matchAll(patternOf(term))) {
      const startIndex = match.index;
      const endIndex = startIndex + match[0].length;
      if (spans.some((span) => startIndex < span.endIndex && span.startIndex < endIndex)) continue;
      const replacement =
        term.replacement !== ""
          ? term.replacement
          : term.kind === "name"
            ? standInForName(match[0], vault)
            : CUSTOM_TERM_DEFAULT_REPLACEMENTS[term.kind];
      spans.push({
        startIndex,
        endIndex,
        category: "custom",
        kind: "swapped",
        ladder: [match[0], replacement],
      });
    }
  }
  return spans;
}
