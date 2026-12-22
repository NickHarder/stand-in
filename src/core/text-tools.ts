/**
 * Small readings of plain text the detectors share: words with their positions, the sentence a
 * position is in, and the words just before a position.
 */

/** A stretch of a text: its first character, and one past its last. */
export interface TextRange {
  readonly startIndex: number;
  readonly endIndex: number;
}

/** One word of the text and where it is. */
export interface WordToken {
  /** The word as written, without a trailing possessive "'s". */
  readonly text: string;
  /** Index of its first character. */
  readonly startIndex: number;
  /** Index one past its last character (before any possessive). */
  readonly endIndex: number;
  /** Whether its first letter is upper case. */
  readonly isCapitalised: boolean;
  /** Whether it opens a sentence (first in the text, or after ". ", "! ", "? " or a new line). */
  readonly opensSentence: boolean;
}

/** A word: letters, then letters, digits, apostrophes, full stops inside, hyphens and ampersands. */
const WORD_PATTERN = /[\p{L}][\p{L}\p{M}\d'’.&-]*/gu;

/** A possessive ending to set aside, so "Harvard's" is read as "Harvard". */
const POSSESSIVE_PATTERN = /['’]s$/u;

/** How far back, in characters, a word looks for the end of the sentence before it. */
const SENTENCE_OPENING_CHARACTERS = 12;

/** Split text into its words, with their positions. */
export function wordTokensOf(text: string): WordToken[] {
  const tokens: WordToken[] = [];
  for (const match of text.matchAll(WORD_PATTERN)) {
    const rawWord = match[0];
    const startIndex = match.index;
    const withoutTrailingStop =
      rawWord.endsWith(".") &&
      !/^(?:[A-Z]\.)+$|^(?:St|Mt|Ft|Dr|Mr|Mrs|Ms|Mx|Prof|Jr|Sr)\.$/.test(rawWord)
        ? rawWord.replace(/\.+$/u, "")
        : rawWord;
    const word = withoutTrailingStop.replace(POSSESSIVE_PATTERN, "").replace(/[-&]+$/u, "");
    if (word === "") {
      continue;
    }
    const firstCharacter = word.charAt(0);
    const textBefore = text.slice(
      Math.max(0, startIndex - SENTENCE_OPENING_CHARACTERS),
      startIndex,
    );
    const opensSentence = /(?:^|[.!?]\s+|\n\s*|^\s*["“(]?)$/u.test(textBefore);
    tokens.push({
      text: word,
      startIndex,
      endIndex: startIndex + word.length,
      isCapitalised: firstCharacter !== firstCharacter.toLowerCase(),
      opensSentence,
    });
  }
  return tokens;
}

/** The start and end of the sentence a position is in. */
export function sentenceAround(text: string, index: number): { start: number; end: number } {
  let start = index;
  while (start > 0) {
    const previous = text.charAt(start - 1);
    if (previous === "\n" || (/[.!?]/.test(previous) && /\s/.test(text.charAt(start) || " "))) {
      break;
    }
    start -= 1;
  }
  let end = index;
  while (end < text.length) {
    const current = text.charAt(end);
    if (current === "\n") {
      break;
    }
    if (/[.!?]/.test(current) && /\s|$/.test(text.charAt(end + 1) || "")) {
      end += 1;
      break;
    }
    end += 1;
  }
  return { start, end };
}

/** Words that open a question or a request when a sentence starts with them. */
const QUESTION_OPENERS =
  /^\s*(?:please\s+)?(?:give|show me|name (?:a|an|the|some|one|two|three|four|five|ten|\d+)|what|where|when|which|who|how|why|can|could|should|would|will|is|are|do|does|did|any|recommend|suggest|find|list|tell me|write|draft|help me|plan|compare|prepare|create|make)\b/i;

/** Whether the sentence a position is in asks something or asks for something. */
export function isInQuestion(text: string, index: number): boolean {
  const { start, end } = sentenceAround(text, index);
  const sentence = text.slice(start, end).trim();
  return sentence.endsWith("?") || QUESTION_OPENERS.test(sentence);
}

/**
 * Which characters of a text are taken, so asking whether a stretch overlaps any of thousands of
 * others costs the stretch's own length, not a walk through all of them.
 */
export class TextMask {
  private readonly taken: Uint8Array;

  constructor(textLength: number, ranges: Iterable<TextRange> = []) {
    this.taken = new Uint8Array(textLength);
    for (const range of ranges) this.add(range);
  }

  /** Take a stretch. */
  add(range: TextRange): void {
    this.taken.fill(1, range.startIndex, range.endIndex);
  }

  /** Whether any character of a stretch is taken. */
  overlaps(range: TextRange): boolean {
    for (let index = range.startIndex; index < range.endIndex; index += 1) {
      if (this.taken[index] === 1) return true;
    }
    return false;
  }
}

/** The text just before a position, at most a number of characters, within its line. */
export function textJustBefore(text: string, index: number, characterCount: number): string {
  const window = text.slice(Math.max(0, index - characterCount), index);
  const lastNewLine = window.lastIndexOf("\n");
  return lastNewLine === -1 ? window : window.slice(lastNewLine + 1);
}

/** The text just after a position, at most a number of characters, within its line. */
export function textJustAfter(text: string, index: number, characterCount: number): string {
  const window = text.slice(index, index + characterCount);
  const firstNewLine = window.indexOf("\n");
  return firstNewLine === -1 ? window : window.slice(0, firstNewLine);
}

/** "a" or "an" before a phrase, by its first letter. */
export function indefiniteArticleFor(phrase: string): "a" | "an" {
  const soundsLikeAConsonant = /^(?:uni|use|usu|eu|one|once)/i.test(phrase);
  return /^[aeiou]/i.test(phrase) && !soundsLikeAConsonant ? "an" : "a";
}

/** A phrase with "a" or "an" before it. */
export function withIndefiniteArticle(phrase: string): string {
  return `${indefiniteArticleFor(phrase)} ${phrase}`;
}
