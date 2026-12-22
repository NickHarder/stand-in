/** The first names Stand-In knows, and what it knows of each. */
import { EXTRA_FIRST_NAME_ENTRIES } from "../data/extra-first-names.ts";
import { FIRST_NAME_ENTRIES, LESS_COMMON_FIRST_NAMES } from "../data/word-lists.ts";
import type { NameGender } from "./stand-ins.ts";

/** A first name's gender and whether it is also an ordinary word. */
interface FirstNameFacts {
  readonly gender: NameGender;
  readonly isOrdinaryWord: boolean;
  /** Whether it is known only from the longer list, so alone it needs a sign that it is a person. */
  readonly isLessCommon: boolean;
}

/** The first names, built on first use. */
let firstNameIndex: Map<string, FirstNameFacts> | null = null;

/** A name without its accents, as the lists write most: "Tomás" as "Tomas". */
function withoutAccents(name: string): string {
  return name.normalize("NFD").replace(/\p{M}/gu, "");
}

/** What the lists know of a first name, accents aside; nothing when it is not one. */
export function firstNameFacts(name: string): FirstNameFacts | undefined {
  return firstNames().get(name) ?? firstNames().get(withoutAccents(name));
}

/** Whether a word is a common first name and not a word besides. */
export function isPlainFirstName(word: string): boolean {
  const facts = firstNameFacts(word);
  return facts !== undefined && !facts.isOrdinaryWord && !facts.isLessCommon;
}

/** Build the first-name index from the bundled lists. */
function firstNames(): Map<string, FirstNameFacts> {
  if (firstNameIndex) {
    return firstNameIndex;
  }
  const index = new Map<string, FirstNameFacts>();
  for (const [gender, names] of Object.entries(LESS_COMMON_FIRST_NAMES)) {
    for (const name of names.split(" ")) {
      index.set(name, { gender: gender as NameGender, isOrdinaryWord: false, isLessCommon: true });
    }
  }
  for (const entry of `${FIRST_NAME_ENTRIES} ${EXTRA_FIRST_NAME_ENTRIES}`.split(/\s+/)) {
    const [name, code] = entry.split(":");
    if (!name || !code) {
      continue;
    }
    const gender = (code.charAt(0) as NameGender) || "n";
    index.set(name, { gender, isOrdinaryWord: code.endsWith("*"), isLessCommon: false });
  }
  firstNameIndex = index;
  return index;
}

/** A word with only its first letter a capital: "SARAH" and "sarah" as "Sarah". */
export function inNameCase(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}
