/**
 * Hard identifiers: email addresses, phone numbers, card numbers (Luhn-checked), US Social
 * Security and UK National Insurance numbers, IBANs (mod-97-checked), IP addresses and API keys;
 * and the parts of a postal address below the town: the street line and the postcode.
 *
 * Contacts and identifiers are swapped (a stand-in the extension remembers); the street and
 * postcode are generalised away, since the town after them says enough.
 */
import type { StandInVault } from "./stand-ins.ts";
import { textJustAfter, textJustBefore } from "./text-tools.ts";
import type { DetectedSpan } from "./types.ts";

/** An email address. */
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/** Something shaped like a phone number: groups of digits with spaces, dots or dashes. */
const PHONE_PATTERN =
  /(?<![\w+/])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d{2,5}(?:[\s.-]\d{2,5}){1,4}(?![\w/])/g;

/** Something shaped like a card number: 13 to 19 digits, maybe in groups. */
const CARD_PATTERN = /(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g;

/** A US Social Security number, written with its dashes. */
const SOCIAL_SECURITY_PATTERN = /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g;

/** A UK National Insurance number. */
const NATIONAL_INSURANCE_PATTERN =
  /\b[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z] ?\d{2} ?\d{2} ?\d{2} ?[A-D]\b/g;

/** An IBAN, with or without spaces. */
const IBAN_PATTERN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g;

/** An IPv4 address. */
const IP_ADDRESS_PATTERN =
  /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g;

/** API keys of the services people paste most: OpenAI, Anthropic, AWS, GitHub, Slack, Google, GitLab. */
const SECRET_KEY_PATTERN =
  /\b(?:sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}|glpat-[A-Za-z0-9_-]{20,})/g;

/** The words that end a street line. */
const STREET_TYPES =
  "Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Place|Pl|Terrace|Close|Crescent|Parkway|Pkwy|Highway|Hwy|Square|Sq|Circle|Cir|Trail|Row|Mews|Gardens|Grove";

/** A street line: a house number, one to three capitalised words, a street type, maybe a flat. */
const STREET_PATTERN = new RegExp(
  `\\b\\d{1,5}[A-Za-z]?\\s+(?:[A-Z][A-Za-z'’.-]*\\s+){1,3}(?:${STREET_TYPES})\\b\\.?(?:,?\\s*(?:Apt|Apartment|Unit|Suite|Ste|Flat|#)\\.?\\s*[\\w-]+)?`,
  "g",
);

/** The US states' two-letter codes, which a ZIP code follows. */
export const US_STATE_CODES: Readonly<Record<string, string>> = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
  DC: "District of Columbia",
};

/** A ZIP code after a state's code: "MI 48104". The code is kept; the ZIP goes. */
const STATE_AND_ZIP_PATTERN = /\b([A-Z]{2}),?(\s+\d{5}(?:-\d{4})?)\b/g;

/** A ZIP code named as one: "zip 48104", "ZIP code: 48104". */
const NAMED_ZIP_PATTERN = /\b(?:zip|zipcode|zip code|postal code)\s*:?\s*(\d{5}(?:-\d{4})?)\b/gi;

/** A full UK postcode. */
const UK_POSTCODE_PATTERN = /\b[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}\b/g;

/** Whether a string of digits passes the Luhn check card numbers carry. */
export function passesLuhnCheck(digits: string): boolean {
  let sum = 0;
  let doubleThis = false;
  for (let position = digits.length - 1; position >= 0; position -= 1) {
    const digit = Number(digits.charAt(position));
    const added = doubleThis ? (digit * 2 > 9 ? digit * 2 - 9 : digit * 2) : digit;
    sum += added;
    doubleThis = !doubleThis;
  }
  return sum % 10 === 0;
}

/** Whether an IBAN passes its mod-97 check. */
export function passesIbanCheck(iban: string): boolean {
  const compact = iban.replace(/\s+/g, "");
  const rearranged = compact.slice(4) + compact.slice(0, 4);
  const asDigits = [...rearranged]
    .map((character) =>
      /[A-Z]/.test(character) ? String(character.charCodeAt(0) - 55) : character,
    )
    .join("");
  let remainder = 0;
  for (const digit of asDigits) {
    remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

/** A swapped span with its stand-in. */
function swappedSpan(
  startIndex: number,
  original: string,
  category: DetectedSpan["category"],
  standIn: string,
): DetectedSpan {
  return {
    startIndex,
    endIndex: startIndex + original.length,
    category,
    kind: "swapped",
    ladder: [original, standIn],
  };
}

/** Find the contacts and identifiers in a text, with stand-ins from the vault. */
export function detectIdentifiers(text: string, vault: StandInVault): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  for (const match of text.matchAll(EMAIL_PATTERN)) {
    spans.push(swappedSpan(match.index, match[0], "email", vault.standInForEmail(match[0])));
  }
  for (const match of text.matchAll(SECRET_KEY_PATTERN)) {
    spans.push(
      swappedSpan(
        match.index,
        match[0],
        "secret-key",
        vault.standInForIdentifier(match[0], "API key"),
      ),
    );
  }
  for (const match of text.matchAll(CARD_PATTERN)) {
    const digits = match[0].replace(/\D/g, "");
    if (passesLuhnCheck(digits) && !/^(\d)\1+$/.test(digits)) {
      spans.push(
        swappedSpan(
          match.index,
          match[0],
          "card-number",
          vault.standInForIdentifier(match[0], "card number"),
        ),
      );
    }
  }
  for (const match of text.matchAll(SOCIAL_SECURITY_PATTERN)) {
    spans.push(
      swappedSpan(
        match.index,
        match[0],
        "government-id",
        vault.standInForIdentifier(match[0], "SSN"),
      ),
    );
  }
  for (const match of text.matchAll(NATIONAL_INSURANCE_PATTERN)) {
    spans.push(
      swappedSpan(
        match.index,
        match[0],
        "government-id",
        vault.standInForIdentifier(match[0], "NI number"),
      ),
    );
  }
  for (const match of text.matchAll(IBAN_PATTERN)) {
    if (passesIbanCheck(match[0])) {
      spans.push(
        swappedSpan(
          match.index,
          match[0],
          "bank-account",
          vault.standInForIdentifier(match[0], "IBAN"),
        ),
      );
    }
  }
  for (const match of text.matchAll(IP_ADDRESS_PATTERN)) {
    spans.push(
      swappedSpan(
        match.index,
        match[0],
        "ip-address",
        vault.standInForIdentifier(match[0], "IP address"),
      ),
    );
  }
  for (const match of text.matchAll(PHONE_PATTERN)) {
    const digitCount = match[0].replace(/\D/g, "").length;
    const looksLikeYears = /^(?:19|20)\d\d\s*[-–]\s*(?:19|20)?\d\d$/.test(match[0]);
    if (digitCount >= 10 && digitCount <= 15 && !looksLikeYears) {
      spans.push(swappedSpan(match.index, match[0], "phone", vault.standInForPhone(match[0])));
    }
  }
  spans.push(...detectAddressParts(text));
  return spans;
}

/** Find street lines and postcodes, which are generalised away. */
function detectAddressParts(text: string): DetectedSpan[] {
  const spans: DetectedSpan[] = [];
  for (const match of text.matchAll(STREET_PATTERN)) {
    const after = textJustAfter(text, match.index + match[0].length, 4);
    const commaBeforeTown = /^,\s*(?=[A-Z])/.exec(after);
    if (commaBeforeTown) {
      const endIndex = match.index + match[0].length + commaBeforeTown[0].length;
      const atBefore = /\b(?:at|on)\s+$/i.exec(textJustBefore(text, match.index, 4));
      const startIndex = match.index - (atBefore?.[0].length ?? 0);
      spans.push({
        startIndex,
        endIndex,
        category: "street-address",
        kind: "generalised",
        ladder: [text.slice(startIndex, endIndex), atBefore ? "in " : ""],
      });
    } else {
      spans.push({
        startIndex: match.index,
        endIndex: match.index + match[0].length,
        category: "street-address",
        kind: "generalised",
        ladder: [match[0], "[street address]"],
      });
    }
  }
  for (const match of text.matchAll(STATE_AND_ZIP_PATTERN)) {
    const stateCode = match[1] ?? "";
    const zipWithSpace = match[2] ?? "";
    if (stateCode in US_STATE_CODES) {
      const startIndex = match.index + match[0].length - zipWithSpace.length;
      spans.push({
        startIndex,
        endIndex: startIndex + zipWithSpace.length,
        category: "postcode",
        kind: "generalised",
        ladder: [zipWithSpace, ""],
      });
    }
  }
  for (const match of text.matchAll(NAMED_ZIP_PATTERN)) {
    const zip = match[1] ?? "";
    const startIndex = match.index + match[0].length - zip.length;
    spans.push({
      startIndex,
      endIndex: startIndex + zip.length,
      category: "postcode",
      kind: "generalised",
      ladder: [zip, "[ZIP code]"],
    });
  }
  for (const match of text.matchAll(UK_POSTCODE_PATTERN)) {
    const before = textJustBefore(text, match.index, 3);
    const separator = /,?\s+$/.exec(before);
    if (
      separator &&
      /[A-Za-z]/.test(before.slice(0, before.length - separator[0].length).slice(-1))
    ) {
      const startIndex = match.index - separator[0].length;
      spans.push({
        startIndex,
        endIndex: match.index + match[0].length,
        category: "postcode",
        kind: "generalised",
        ladder: [text.slice(startIndex, match.index + match[0].length), ""],
      });
    } else {
      spans.push({
        startIndex: match.index,
        endIndex: match.index + match[0].length,
        category: "postcode",
        kind: "generalised",
        ladder: [match[0], "[postcode]"],
      });
    }
  }
  return spans;
}
