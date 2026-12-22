/**
 * Numbered identifiers beyond the common ones of `detect-identifiers.ts`: tax, passport, licence,
 * health and bank numbers of several countries, crypto wallets, MAC addresses and profile links.
 *
 * The patterns, context words and checksums are ported from Microsoft Presidio's predefined
 * recognizers (presidio-analyzer 2.2.366, MIT License, https://github.com/microsoft/presidio).
 * Presidio scores a match and raises the score when a context word stands nearby; here the same
 * idea is a yes or no: a recognizer whose format and checksum are distinctive enough on their own
 * takes a match as it is, and one whose format is common (nine digits, a letter and eight digits)
 * takes a match only when one of its context words stands just before it or just after it, on the
 * same line. Everything runs in the page's memory, as Presidio's rules do on a server.
 */
import { PHONE_CUE } from "./detect-identifiers.ts";
import { isPlainFirstName } from "./first-names.ts";
import { sha256 } from "./sha256.ts";
import type { StandInVault } from "./stand-ins.ts";
import { textJustBefore } from "./text-tools.ts";
import type { DetailCategory, DetectedSpan } from "./types.ts";

/** One ported recognizer. */
interface NumberedIdRecognizer {
  /** What the stand-in calls it: "[NHS number]". */
  readonly label: string;
  readonly category: DetailCategory;
  /** The pattern, global; the whole match is the identifier. */
  readonly pattern: RegExp;
  /** Words that, near a match, say what it is. */
  readonly contextWords: readonly string[];
  /** Whether a match counts only with a context word near it. */
  readonly needsContext: boolean;
  /** A check on the match, such as a checksum; absent means any match of the pattern. */
  readonly isValid?: (match: string) => boolean;
}

/** How far before a match, in characters, a context word may stand. */
const CONTEXT_CHARACTERS_BEFORE = 48;

/** How far after a match, in characters, a context word may stand. */
const CONTEXT_CHARACTERS_AFTER = 24;

/** The digits of a text. */
function digitsOf(text: string): number[] {
  return [...text.replace(/\D/g, "")].map(Number);
}

/** The Luhn check, on a string of digits. */
function passesLuhn(digits: readonly number[]): boolean {
  let total = 0;
  [...digits].reverse().forEach((digit, position) => {
    const doubled = position % 2 === 1 ? digit * 2 : digit;
    total += doubled > 9 ? doubled - 9 : doubled;
  });
  return total % 10 === 0;
}

/** A weighted sum of digits, for the checks below. */
function weightedSum(digits: readonly number[], weights: readonly number[]): number {
  return weights.reduce((total, weight, index) => total + weight * (digits[index] ?? 0), 0);
}

/** The UK NHS number's check: weights 10 down to 1, the sum a multiple of 11. */
function passesNhsCheck(match: string): boolean {
  const digits = digitsOf(match);
  return digits.length === 10 && weightedSum(digits, [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]) % 11 === 0;
}

/** The ABA routing number's check: weights 3, 7, 1 repeated, the sum a multiple of 10. */
function passesRoutingCheck(match: string): boolean {
  const digits = digitsOf(match);
  return digits.length === 9 && weightedSum(digits, [3, 7, 1, 3, 7, 1, 3, 7, 1]) % 10 === 0;
}

/** The DEA number's check, on the seven digits after its two letters. */
function passesDeaCheck(match: string): boolean {
  const digits = digitsOf(match.slice(2));
  if (digits.length !== 7) return false;
  const [first = 0, second = 0, third = 0, fourth = 0, fifth = 0, sixth = 0, check] = digits;
  return (first + third + fifth + 2 * (second + fourth + sixth)) % 10 === check;
}

/** The Australian tax file number's check. */
function passesTaxFileNumberCheck(match: string): boolean {
  const digits = digitsOf(match);
  return digits.length === 9 && weightedSum(digits, [1, 4, 3, 7, 5, 8, 6, 9, 10]) % 11 === 0;
}

/** The Australian Medicare number's check: the ninth digit is the weighted sum's last. */
function passesMedicareCheck(match: string): boolean {
  const digits = digitsOf(match);
  return digits.length === 10 && weightedSum(digits, [1, 3, 7, 9, 1, 3, 7, 9]) % 10 === digits[8];
}

/** Verhoeff's tables, for the Aadhaar number. */
const VERHOEFF_MULTIPLICATION = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_PERMUTATION = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

/** The Aadhaar number's check: twelve digits, the first 2 or more, Verhoeff, not a palindrome. */
function passesAadhaarCheck(match: string): boolean {
  const digits = digitsOf(match);
  const written = digits.join("");
  if (digits.length !== 12 || (digits[0] ?? 0) < 2) return false;
  if (written === [...written].reverse().join("")) return false;
  let check = 0;
  [...digits].reverse().forEach((digit, position) => {
    const permuted = VERHOEFF_PERMUTATION[position % 8]?.[digit] ?? 0;
    check = VERHOEFF_MULTIPLICATION[check]?.[permuted] ?? 0;
  });
  return check === 0;
}

/** Whether a MAC address is a real one, not all zeros or the broadcast address. */
function isRealMacAddress(match: string): boolean {
  const hex = match.replace(/[:.-]/g, "").toUpperCase();
  return hex !== "000000000000" && hex !== "FFFFFFFFFFFF";
}

/** The base58 alphabet Bitcoin addresses are written in. */
const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** A base58 text as bytes, or null when a character is not base58. */
function base58Bytes(text: string): Uint8Array | null {
  let value = 0n;
  for (const character of text) {
    const digit = BASE58_ALPHABET.indexOf(character);
    if (digit < 0) return null;
    value = value * 58n + BigInt(digit);
  }
  const bytes: number[] = [];
  while (value > 0n) {
    bytes.unshift(Number(value % 256n));
    value /= 256n;
  }
  const leadingZeros = /^1*/.exec(text)?.[0].length ?? 0;
  return new Uint8Array([...new Array<number>(leadingZeros).fill(0), ...bytes]);
}

/** Whether a legacy Bitcoin address (1… or 3…) carries a good double-SHA-256 checksum. */
function passesBase58Check(address: string): boolean {
  const bytes = base58Bytes(address);
  if (bytes === null || bytes.length < 5) return false;
  const payload = bytes.slice(0, -4);
  const checksum = sha256(sha256(payload)).slice(0, 4);
  return checksum.every((byte, index) => byte === bytes[bytes.length - 4 + index]);
}

/** The characters of a Bech32 address's data part. */
const BECH32_CHARACTERS = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

/** The Bech32 checksum's polynomial over a list of five-bit values. */
function bech32Polymod(values: readonly number[]): number {
  const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let checksum = 1;
  for (const value of values) {
    const top = checksum >>> 25;
    checksum = (((checksum & 0x1ffffff) << 5) ^ value) >>> 0;
    generators.forEach((generator, bit) => {
      if ((top >>> bit) & 1) checksum = (checksum ^ generator) >>> 0;
    });
  }
  return checksum;
}

/** Whether a SegWit Bitcoin address (bc1…) carries a good Bech32 or Bech32m checksum. */
function passesBech32Check(address: string): boolean {
  if (address !== address.toLowerCase() && address !== address.toUpperCase()) return false;
  const lower = address.toLowerCase();
  const separator = lower.lastIndexOf("1");
  if (separator < 1 || separator + 7 > lower.length || lower.length > 90) return false;
  const humanPart = lower.slice(0, separator);
  const data = [...lower.slice(separator + 1)].map((character) =>
    BECH32_CHARACTERS.indexOf(character),
  );
  if (data.some((value) => value < 0)) return false;
  const expanded = [
    ...[...humanPart].map((character) => character.charCodeAt(0) >> 5),
    0,
    ...[...humanPart].map((character) => character.charCodeAt(0) & 31),
  ];
  const checksum = bech32Polymod([...expanded, ...data]);
  return checksum === 1 || checksum === 0x2bc830a3;
}

/** Whether a Bitcoin address passes the check of its kind. */
function passesBitcoinCheck(address: string): boolean {
  return address.toLowerCase().startsWith("bc1")
    ? passesBech32Check(address)
    : passesBase58Check(address);
}

/** The US driver's license formats Presidio lists, one alternation, less those as short as "F1". */
const US_DRIVER_LICENSE_FORMATS =
  "[A-Z][0-9]{4,6}|[A-Z][0-9]{5,9}|[A-Z][0-9]{6,8}|[A-Z][0-9]{4,8}|[A-Z][0-9]{9,11}|[A-Z]{1,2}[0-9]{5,6}|H[0-9]{8}|V[0-9]{6}|X[0-9]{8}|[A-Z]{2}[0-9]{4,7}|[0-9]{2}[A-Z]{3}[0-9]{5,6}|[A-Z][0-9]{13,14}|[A-Z][0-9]{18}|[A-Z][0-9]{6}R|[A-Z][0-9]{9}|[A-Z][0-9]{4,12}|[0-9]{9}[A-Z]|[A-Z]{2}[0-9]{6}[A-Z]|[0-9]{8}[A-Z]{2}|[0-9]{3}[A-Z]{2}[0-9]{4}|[A-Z][0-9][A-Z][0-9][A-Z]|[0-9]{7,8}[A-Z]|[0-9]{6,14}|[0-9]{16}";

/** The letters a Medicare Beneficiary Identifier uses. */
const MBI_LETTER = "[ACDEFGHJKMNPQRTUVWXY]";
const MBI_LETTER_OR_DIGIT = "[0-9ACDEFGHJKMNPQRTUVWXY]";
const MBI_BODY = [
  `[1-9]${MBI_LETTER}${MBI_LETTER_OR_DIGIT}[0-9]`,
  `${MBI_LETTER}${MBI_LETTER_OR_DIGIT}[0-9]`,
  `${MBI_LETTER}${MBI_LETTER}[0-9][0-9]`,
];

/** What a file kept on a person is called, before its number. */
const PERSONAL_RECORD =
  "case|claim|policy|member(?:ship)?|patient|medical record|student|employee|booking|confirmation|reservation|frequent flyer|visa|green card|alien(?: registration)?|application";

/** "@sarah_lee92": a handle that opens with a first name and goes on. */
function isPersonalHandle(match: string): boolean {
  const firstPart = /^@([a-z]{3,})(?=[_.\d])/i.exec(match)?.[1]?.toLowerCase() ?? "";
  return isPlainFirstName(firstPart.charAt(0).toUpperCase() + firstPart.slice(1));
}

/** The recognizers, the more particular first: where two match one stretch, the first wins. */
const RECOGNIZERS: readonly NumberedIdRecognizer[] = [
  {
    label: "NHS number",
    category: "health-id",
    pattern: /\b\d{3}[- ]?\d{3}[- ]?\d{4}\b/g,
    contextWords: ["nhs", "national health service", "health service", "health authority"],
    needsContext: true,
    isValid: passesNhsCheck,
  },
  {
    label: "Medicare number",
    category: "health-id",
    pattern: new RegExp(`\\b${MBI_BODY.join("-")}\\b`, "g"),
    contextWords: ["medicare", "mbi", "beneficiary", "medicaid"],
    needsContext: false,
  },
  {
    label: "Medicare number",
    category: "health-id",
    pattern: new RegExp(`\\b${MBI_BODY.join("")}\\b`, "g"),
    contextWords: ["medicare", "mbi", "beneficiary", "medicaid"],
    needsContext: true,
  },
  {
    label: "Medicare number",
    category: "health-id",
    pattern: /\b[2-6]\d{3}\s?\d{5}\s?\d\b/g,
    contextWords: ["medicare"],
    needsContext: true,
    isValid: passesMedicareCheck,
  },
  {
    label: "DEA number",
    category: "health-id",
    pattern: /\b[ABCDEFGHJKLMPRSTUX][A-Z9]\d{7}\b/gi,
    contextWords: ["dea", "prescriber", "medical license", "medical licence"],
    needsContext: true,
    isValid: passesDeaCheck,
  },
  {
    label: "ITIN",
    category: "government-id",
    pattern: /\b9\d{2}[- ](?:5\d|6[0-5]|7\d|8[0-8]|9[0-24-9])[- ]\d{4}\b/g,
    contextWords: ["itin", "taxpayer", "tax"],
    needsContext: false,
  },
  {
    label: "ITIN",
    category: "government-id",
    pattern: /\b9\d{2}(?:5\d|6[0-5]|7\d|8[0-8]|9[0-24-9])\d{4}\b/g,
    contextWords: ["itin", "taxpayer", "tax id", "taxid", "tin"],
    needsContext: true,
  },
  {
    label: "TFN",
    category: "government-id",
    pattern: /\b\d{3}\s?\d{3}\s?\d{3}\b/g,
    contextWords: ["tax file number", "tfn"],
    needsContext: true,
    isValid: passesTaxFileNumberCheck,
  },
  {
    label: "SIN",
    category: "government-id",
    pattern: /\b[1-79]\d{2}([- ])\d{3}\1\d{3}\b/g,
    contextWords: ["sin", "social insurance"],
    needsContext: false,
    isValid: (match) => passesLuhn(digitsOf(match)),
  },
  {
    label: "SIN",
    category: "government-id",
    pattern: /\b[1-79]\d{8}\b/g,
    contextWords: ["sin", "social insurance", "assurance sociale"],
    needsContext: true,
    isValid: (match) => passesLuhn(digitsOf(match)),
  },
  {
    label: "Aadhaar number",
    category: "government-id",
    pattern: /\b\d{4}[- ]\d{4}[- ]\d{4}\b/g,
    contextWords: ["aadhaar", "aadhar", "uidai"],
    needsContext: false,
    isValid: passesAadhaarCheck,
  },
  {
    label: "Aadhaar number",
    category: "government-id",
    pattern: /\b\d{12}\b/g,
    contextWords: ["aadhaar", "aadhar", "uidai"],
    needsContext: true,
    isValid: passesAadhaarCheck,
  },
  {
    label: "PAN",
    category: "government-id",
    pattern: /\b[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]\b/g,
    contextWords: ["pan", "permanent account number"],
    needsContext: false,
  },
  {
    label: "passport number",
    category: "government-id",
    pattern: /\b(?:[A-Z]\d{8}|\d{9})\b/g,
    contextWords: ["passport"],
    needsContext: true,
  },
  {
    label: "driver's license",
    category: "government-id",
    pattern: new RegExp(`\\b(?:${US_DRIVER_LICENSE_FORMATS})\\b`, "g"),
    contextWords: ["driver", "driving", "license", "licence", "dl", "permit"],
    needsContext: true,
  },
  {
    label: "routing number",
    category: "bank-account",
    pattern: /\b[0123678]\d{8}\b|\b[0123678]\d{3}-\d{4}-\d\b/g,
    contextWords: ["routing", "aba", "transit number"],
    needsContext: true,
    isValid: passesRoutingCheck,
  },
  {
    label: "account number",
    category: "bank-account",
    pattern: /\b\d{8,17}\b/g,
    contextWords: ["account", "acct", "a/c", "bank", "checking", "savings", "debit"],
    needsContext: true,
  },
  {
    label: "wallet address",
    category: "crypto-wallet",
    pattern: /\b(?:bc1[a-zA-HJ-NP-Z0-9]{25,87}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})\b/g,
    contextWords: ["wallet", "btc", "bitcoin", "crypto"],
    needsContext: false,
    isValid: passesBitcoinCheck,
  },
  {
    label: "wallet address",
    category: "crypto-wallet",
    pattern: /\b0x[0-9a-fA-F]{40}\b/g,
    contextWords: ["wallet", "eth", "ethereum", "crypto"],
    needsContext: false,
  },
  {
    label: "MAC address",
    category: "device-id",
    pattern:
      /\b[0-9A-Fa-f]{2}([:-])(?:[0-9A-Fa-f]{2}\1){4}[0-9A-Fa-f]{2}\b|\b[0-9A-Fa-f]{4}\.[0-9A-Fa-f]{4}\.[0-9A-Fa-f]{4}\b/g,
    contextWords: ["mac", "hardware address", "ethernet"],
    needsContext: false,
    isValid: isRealMacAddress,
  },
  {
    label: "profile link",
    category: "profile-link",
    pattern:
      /(?<![\w.@-])(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/[\w%-]+|facebook\.com\/(?!(?:groups|events|watch|marketplace|sharer|share|help|policies|business|pages|photo|reel|login)\b)[\w.]+|(?:instagram|threads)\.com\/(?!(?:p|reel|reels|explore|stories|accounts|about)\b)@?[\w.]+|(?:x|twitter)\.com\/(?!(?:i|home|search|intent|share|explore|hashtag|settings|login)\b)\w+|tiktok\.com\/@[\w.]+|github\.com\/(?!(?:features|pricing|about|login|join|explore|topics|marketplace|settings)\b)[\w-]+(?![\w/-]))\/?/gi,
    contextWords: [],
    needsContext: false,
  },
  {
    label: "VIN",
    category: "device-id",
    pattern: /\b(?=[A-Z\d]*\d)[A-HJ-NPR-Z\d]{17}\b/g,
    contextWords: ["vin", "vehicle", "car", "chassis"],
    needsContext: true,
  },
  {
    label: "license plate",
    category: "device-id",
    pattern:
      /(?<=\b(?:licen[cs]e plate|number plate|registration plate|plate number)(?: number)?(?: is|:)? )(?=[A-Z -]*\d)[A-Z\d]{2,4}[ -]?[A-Z\d]{2,4}\b/g,
    contextWords: [],
    needsContext: false,
  },
  {
    label: "reference number",
    category: "government-id",
    pattern: new RegExp(
      `(?<=\\b(?:(?:${PERSONAL_RECORD})\\s(?:number|no\\.?|id|ref(?:erence)?|code)|MRN|PNR)(?:\\s(?:is|was)|:|\\s#)?\\s#?)(?=[A-Z\\d-]*\\d)[A-Z\\d][A-Z\\d-]{3,18}[A-Z\\d]\\b`,
      "gi",
    ),
    contextWords: [],
    needsContext: false,
  },
  {
    label: "user name",
    category: "profile-link",
    pattern: /(?<![\w./@])@[a-z]\w*(?:\.\w+)*/gi,
    contextWords: [],
    needsContext: false,
    isValid: isPersonalHandle,
  },
  {
    label: "user name",
    category: "profile-link",
    pattern:
      /(?<=(?:\/Users|\/home|\b[A-Z]:\\{1,2}Users)[/\\]{1,2})(?!(?:Shared|Public|Default|runner|ubuntu|user|username|you|name|node|root|admin)\b)[\w.-]+(?: [A-Z][\w.-]*)?(?=[/\\])/g,
    contextWords: [],
    needsContext: false,
  },
];

/** Whether a context word stands near a stretch of text, on the same line, as a whole word. */
function hasContextNear(
  text: string,
  startIndex: number,
  endIndex: number,
  contextWords: readonly string[],
): boolean {
  const before = text.slice(Math.max(0, startIndex - CONTEXT_CHARACTERS_BEFORE), startIndex);
  const after = text.slice(endIndex, endIndex + CONTEXT_CHARACTERS_AFTER);
  const nearby = `${before.split("\n").at(-1) ?? ""} ${after.split("\n")[0] ?? ""}`.toLowerCase();
  return contextWords.some((word) =>
    new RegExp(`(?:^|[^a-z])${word.replace(/[/.]/g, "\\$&")}(?:[^a-z]|$)`).test(nearby),
  );
}

/** Find the numbered identifiers in a text, with stand-ins from the vault. */
export function detectNumberedIds(text: string, vault: StandInVault): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  const isTaken = (startIndex: number, endIndex: number): boolean =>
    spans.some((span) => startIndex < span.endIndex && span.startIndex < endIndex);
  for (const recognizer of RECOGNIZERS) {
    for (const match of text.matchAll(recognizer.pattern)) {
      const written = match[0].replace(/\/$/, "");
      const startIndex = match.index;
      const endIndex = startIndex + written.length;
      if (isTaken(startIndex, endIndex)) continue;
      if (recognizer.isValid && !recognizer.isValid(written)) continue;
      const isAPhones =
        recognizer.label === "SIN" && PHONE_CUE.test(textJustBefore(text, startIndex, 40));
      if (isAPhones) continue;
      if (
        recognizer.needsContext &&
        !hasContextNear(text, startIndex, endIndex, recognizer.contextWords)
      ) {
        continue;
      }
      spans.push({
        startIndex,
        endIndex,
        category: recognizer.category,
        kind: "swapped",
        ladder: [written, vault.standInForIdentifier(written, recognizer.label)],
      });
    }
  }
  return spans;
}
