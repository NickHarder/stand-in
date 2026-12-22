/**
 * Hard identifiers: email addresses, phone numbers, card numbers (Luhn-checked), US Social
 * Security and UK National Insurance numbers, IBANs (mod-97-checked), IP addresses, API keys and
 * passwords told as such;
 * and the parts of a postal address below the town: the street line and the postcode.
 *
 * Contacts and identifiers are swapped (a stand-in the extension remembers); the street and
 * postcode are generalised away, since the town after them says enough.
 */
import type { StandInVault } from "./stand-ins.ts";
import { textJustAfter, textJustBefore } from "./text-tools.ts";
import type { DetectedSpan } from "./types.ts";

/**
 * An email address. It starts only where a run of its characters starts, so a long unbroken run (a
 * picture pasted as text) is read once, not once for every character in it.
 */
const EMAIL_PATTERN = /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/** Something shaped like a phone number: groups of digits with spaces, dots or dashes. */
const PHONE_PATTERN =
  /(?<![\w+/.-])(?:(?:\+\d{1,3}|1(?=[\s.-]))[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d{2,6}(?:[\s.-]\d{2,6}){1,4}(?![\w/]|[.:-]\d)/g;

/** A phone number written as one run of digits, maybe after a plus. */
const UNBROKEN_PHONE_PATTERN = /(?<![\w+/.-])\+?\d{10,13}(?![\w/-]|[.:]\d)/g;

/** A number in the North American shape: three, three and four digits, maybe after a 1. */
const NORTH_AMERICAN_PHONE_SHAPE = /^(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}$/;

/** A toll-free number, which is a company's or a helpline's, never a person's. */
const TOLL_FREE_SHAPE = /^(?:\+?1[\s.-]?)?\(?8(?:00|33|44|55|66|77|88)\)?[\s.-]/;

/** A national number as Britain, France, Australia and others write it, from its leading 0. */
const NATIONAL_PHONE_SHAPE = /^\(?0\d(?:[\s.()-]*\d){8,9}$/;

/** Nine digits as Spain and Portugal write them, "612 345 678" or "612 34 56 78". */
const NINE_DIGIT_PHONE_SHAPE = /^[679]\d{2}(?:[ .-]\d{3}){2}$|^[679]\d{2}(?:[ .-]\d{2}){3}$/;

/** Words just before a number that say it is a phone's. */
export const PHONE_CUE =
  /(?<!\p{L})(?:call|phone|telephone|tel|mobile|cell|text|whatsapp|signal|fax|ring|reach|my number|contact|mi número|número de teléfono|teléfono|móvil|llám[ae]me|llama|llame|meu número|telefone|celular|numéro de téléphone|mon numéro|téléphone|appel(?:le|ez)|telefonnummer|meine nummer|handy|ruf|anrufen|telefono|cellulare|chiamami|telefoonnummer|bel)(?!\p{L})[^\d\n]{0,24}$/iu;

/** Words just before a number that say it is something else's. */
const NOT_A_PHONE_CUE =
  /\b(?:order|ticket|invoice|tracking|isbn|issn|ref|reference|case|serial|sku|part|model|version|confirmation|booking|account|acct)\b[^\d\n]{0,16}$/i;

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
  /(?<![\w.])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?![\w/]|\.\d)/g;

/** An IPv6 address: all eight groups, or a global one with its zeros left out. */
const IPV6_ADDRESS_PATTERN =
  /(?<![\w:])(?:(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}|[23][0-9a-f]{3}:(?:[0-9a-f]{1,4}:){1,5}:?(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})(?![\w:])/gi;

/** Addresses that are everybody's: this machine, any address, and the public name servers. */
const SHARED_IP_ADDRESSES: ReadonlySet<string> = new Set([
  "0.0.0.0",
  "127.0.0.1",
  "255.255.255.0",
  "255.255.255.255",
  "1.1.1.1",
  "1.0.0.1",
  "8.8.8.8",
  "8.8.4.4",
  "9.9.9.9",
]);

/** Words before four numbers with dots that make them a version. */
const VERSION_CUE = /(?:\bversion|\bv|\brelease|\bbuild)\s*:?\s*$/i;

/**
 * Keys of the services people paste most (OpenAI, Anthropic, AWS, GitHub, Slack, Google, GitLab,
 * Stripe, npm, Hugging Face, SendGrid), signed web tokens, and whole private key blocks.
 */
const SECRET_KEY_PATTERN =
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)|\b(?:sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}|[sr]k_(?:live|test)_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}|glpat-[A-Za-z0-9_-]{20,}|npm_[A-Za-z0-9]{36}|hf_[A-Za-z0-9]{30,}|SG\.[\w-]{16,}\.[\w-]{16,}|eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,})/g;

/** The name and password in an address: "postgres://admin:hunter2@db.example.com". */
const ADDRESS_LOGIN_PATTERN = /(?<=\b[a-z][a-z\d+]{1,14}:\/\/)[^\s:@/]+:[^\s@/]+(?=@)/gi;

/** A password told as one: "my password is hunter2", "pwd: S3cret!". */
const TOLD_PASSWORD_PATTERN =
  /\b(?:password|passcode|passphrase|passwd|pwd)(?:\s+is|\s*[:=])\s*["'“]?((?=[^\s"'”,;]*[\d!@#$%^&*])[^\s"'”,;(){}[\]<>]{3,63}[^\s"'”,;(){}[\]<>.])/gi;

/** A user name told as one: "my username is sarahlee92", "add me on discord: sarahlee92". */
const TOLD_USER_NAME_PATTERN =
  /\b(?:my (?:user ?name|login|handle|gamertag|instagram|insta|snapchat|snap|discord|telegram|tiktok|reddit)(?:\s+is|\s*:)|on (?:instagram|insta|snapchat|discord|telegram)\s*:)\s+@?([a-z\d](?=[\w.]*[\d_.])[\w.]{2,28}\w)/gi;

/** A PIN told as one: "my PIN is 4821". */
const TOLD_PIN_PATTERN = /\b(?:PIN|pin)(?:\s+(?:code|number))?(?:\s+is|\s*:)?\s+(\d{4,8})\b/g;

/** The words that end a street line. */
const STREET_TYPES =
  "Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Place|Pl|Terrace|Close|Crescent|Parkway|Pkwy|Highway|Hwy|Square|Sq|Circle|Cir|Trail|Row|Mews|Gardens|Grove";

/** A street line: a house number, one to three capitalised words, a street type, maybe a flat. */
const STREET_PATTERN = new RegExp(
  `\\b\\d{1,5}[A-Za-z]?\\s+(?:(?:[A-Z][A-Za-z'’.-]*|\\d{1,3}(?:st|nd|rd|th))\\s+){1,3}(?:${STREET_TYPES})\\b\\.?(?:,?\\s*(?:Apt|Apartment|Unit|Suite|Ste|Flat|#)\\.?\\s*[\\w-]+)?`,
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

/** Whether digits in groups are a phone number, by their shape or by the words before them. */
function isPhoneNumber(written: string, before: string): boolean {
  const digitCount = written.replace(/\D/g, "").length;
  if (NINE_DIGIT_PHONE_SHAPE.test(written)) return PHONE_CUE.test(before);
  if (digitCount < 10 || digitCount > 15) return false;
  if (/^(?:19|20)\d\d-\d\d/.test(written) || TOLL_FREE_SHAPE.test(written)) return false;
  if (NOT_A_PHONE_CUE.test(before)) return false;
  return (
    written.startsWith("+") ||
    NORTH_AMERICAN_PHONE_SHAPE.test(written) ||
    NATIONAL_PHONE_SHAPE.test(written) ||
    PHONE_CUE.test(before)
  );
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
  for (const match of [
    ...text.matchAll(IP_ADDRESS_PATTERN),
    ...text.matchAll(IPV6_ADDRESS_PATTERN),
  ]) {
    const isVersion = VERSION_CUE.test(textJustBefore(text, match.index, 12));
    if (SHARED_IP_ADDRESSES.has(match[0]) || isVersion) continue;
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
    if (isPhoneNumber(match[0], textJustBefore(text, match.index, 40))) {
      spans.push(swappedSpan(match.index, match[0], "phone", vault.standInForPhone(match[0])));
    }
  }
  for (const match of text.matchAll(UNBROKEN_PHONE_PATTERN)) {
    const isCued = PHONE_CUE.test(textJustBefore(text, match.index, 40));
    if (match[0].startsWith("+") || isCued) {
      spans.push(swappedSpan(match.index, match[0], "phone", vault.standInForPhone(match[0])));
    }
  }
  for (const pattern of [TOLD_PASSWORD_PATTERN, TOLD_PIN_PATTERN]) {
    for (const match of text.matchAll(pattern)) {
      const secret = match[1] ?? "";
      const startIndex = match.index + match[0].length - secret.length;
      const label = pattern === TOLD_PIN_PATTERN ? "PIN" : "password";
      spans.push(
        swappedSpan(startIndex, secret, "secret-key", vault.standInForIdentifier(secret, label)),
      );
    }
  }
  for (const match of text.matchAll(TOLD_USER_NAME_PATTERN)) {
    const userName = match[1] ?? "";
    const startIndex = match.index + match[0].length - userName.length;
    const standIn = vault.standInForIdentifier(userName, "user name");
    spans.push(swappedSpan(startIndex, userName, "profile-link", standIn));
  }
  for (const match of text.matchAll(ADDRESS_LOGIN_PATTERN)) {
    spans.push(
      swappedSpan(
        match.index,
        match[0],
        "secret-key",
        vault.standInForIdentifier(match[0], "login"),
      ),
    );
  }
  spans.push(...detectAddressParts(text));
  return spans;
}

/** "at 4th and Main", "corner of Broadway and 42nd": two streets that cross, one by its number. */
const STREET_CORNER_PATTERN =
  /\b(?:at|on|near|off|by|corner of|between)\s+(?:the corner of\s+)?(\d{1,3}(?:st|nd|rd|th) (?:and|&) [A-Z][a-z]+|[A-Z][a-z]+ (?:and|&) \d{1,3}(?:st|nd|rd|th))\b(?! (?:century|centuries|grade|graders|place))/g;

/** "i lived at 212 w 9th st": a street line without capitals, after words that say it is one's own. */
const LOWER_CASE_STREET_PATTERN =
  /(?<=\b(?:live|lived|living|address is|house|apartment|flat|place|move|moved|parked)(?: [a-z]+)? (?:at|to|on|is) |\baddress(?: is|:) )\d{1,5} (?:[nsew]\.? )?(?:\d{1,3}(?:st|nd|rd|th)|[a-z]+(?: [a-z]+)?) (?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|court|ct|way|place|close)\b/g;

/** "My therapist's office is on Kingsland Road": a street without its number, somebody's own. */
const OWN_STREET_PATTERN =
  /(?<=\b(?:[Ii] (?:live|lived|work|grew up)|(?:[Mm]y|[Oo]ur) [\p{L}'’ ]{2,40}(?: is|['’]s)?|[Ww]e (?:live|lived)) (?:just )?(?:on|off) )(?:[A-Z][\p{L}'’]+ ){1,2}(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Terrace|Crescent|Boulevard|Blvd)\b(?! [A-Z])/gu;

/** "5 Rue de la Paix, 75002", "Hauptstraße 12", "Calle Mayor 3": street lines of other languages. */
const STREETS_ABROAD: readonly RegExp[] = [
  /\b\d{1,4}(?: ?bis| ?ter)?,? (?:[Rr]ue|[Aa]venue|[Bb]oulevard|[Cc]hemin|[Ii]mpasse|[Aa]llée|[Qq]uai)(?: (?:de|du|des|la|le|les|l['’]|d['’])){0,2} ?[A-ZÉÈ][\p{L}'’-]+(?: [A-ZÉÈ][\p{L}'’-]+)?(?:,? \d{5}\b)?/gu,
  /(?<![\p{L}])[A-ZÄÖÜ][\p{L}-]+(?:straße|strasse|str\.|weg|allee|platz|gasse) \d{1,4}[a-z]?\b/gu,
  /(?<![\p{L}])(?:[Cc]alle|[Aa]venida|[Pp]laza|[Pp]aseo|[Vv]ia|[Vv]iale|[Pp]iazza|[Rr]ua|[Tt]ravessa)(?: (?:de|del|da|do|la|las|los)){0,2} [A-ZÁÉÍÓÚ][\p{L}'’-]+(?: [A-ZÁÉÍÓÚ][\p{L}'’-]+)?,? (?:n[º°.] ?)?\d{1,4}\b/gu,
];

/** A month or a day of the week, which has ordinals beside it too: "on 4th and May". */
const MONTH_OR_DAY =
  /\b(?:January|February|March|April|May|June|July|August|September|October|November|December|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day)\b/;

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
  for (const pattern of [LOWER_CASE_STREET_PATTERN, OWN_STREET_PATTERN, ...STREETS_ABROAD]) {
    for (const match of text.matchAll(pattern)) {
      spans.push({
        startIndex: match.index,
        endIndex: match.index + match[0].length,
        category: "street-address",
        kind: "generalised",
        ladder: [match[0], "[street address]"],
      });
    }
  }
  for (const match of text.matchAll(STREET_CORNER_PATTERN)) {
    const written = match[1] ?? "";
    if (MONTH_OR_DAY.test(written)) continue;
    const startIndex = match.index + match[0].length - written.length;
    spans.push({
      startIndex,
      endIndex: startIndex + written.length,
      category: "street-address",
      kind: "generalised",
      ladder: [written, "[street corner]"],
    });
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
