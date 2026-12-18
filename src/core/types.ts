/**
 * The shapes the detectors and the rewriter share. A detector finds a span of the pasted text and
 * offers a ladder of replacements for it: rung 0 is the text as written, each rung above says less.
 */

/** What kind of detail a span is. */
export type DetailCategory =
  | "custom"
  | "name"
  | "email"
  | "phone"
  | "card-number"
  | "government-id"
  | "bank-account"
  | "ip-address"
  | "health-id"
  | "crypto-wallet"
  | "device-id"
  | "profile-link"
  | "secret-key"
  | "street-address"
  | "postcode"
  | "place"
  | "school"
  | "employer"
  | "age"
  | "date"
  | "year";

/**
 * How a span is changed: "swapped" for a stand-in the extension remembers and can put back
 * ("Sarah Lee" to "Jane Doe"), "generalised" for a wider description that cannot be undone once
 * sent ("Ann Arbor" to "Michigan").
 */
export type ChangeKind = "swapped" | "generalised";

/** A span one detector found, before the rewriter weighs it against the others. */
export interface DetectedSpan {
  /** Index of the span's first character in the pasted text. */
  readonly startIndex: number;
  /** Index one past the span's last character. */
  readonly endIndex: number;
  /** What it is. */
  readonly category: DetailCategory;
  /** How it is changed. */
  readonly kind: ChangeKind;
  /**
   * The replacements, from rung 0 (the span as written) up; an empty string removes the span
   * (a ZIP code after a state).
   */
  readonly ladder: readonly string[];
}

/** A span the rewriter will change, with the rung chosen for it and why. */
export interface Change {
  /** A number unique within one paste, for the preview's controls. */
  readonly changeId: number;
  /** Index of the span's first character in the pasted text. */
  readonly startIndex: number;
  /** Index one past the span's last character. */
  readonly endIndex: number;
  /** The span as written. */
  readonly original: string;
  /** What it is. */
  readonly category: DetailCategory;
  /** How it is changed. */
  readonly kind: ChangeKind;
  /** The replacements, rung 0 being the span as written. */
  readonly ladder: readonly string[];
  /** The rung the rewriter chose; 0 keeps the span as written. */
  readonly level: number;
  /** The rung a click turns the change back on at: the chosen rung, or 1 when it starts at 0. */
  readonly onLevel: number;
  /** One short line on why the rung is what it is, when it is not the default. */
  readonly note: string;
}

/** The groups of detail a person can turn off in the settings. */
export type DetailGroup =
  | "custom"
  | "names"
  | "contacts"
  | "identifiers"
  | "addresses"
  | "places"
  | "schools"
  | "employers"
  | "ages"
  | "dates";

/** Every group, in the order the settings page lists them. */
export const DETAIL_GROUPS: readonly DetailGroup[] = [
  "custom",
  "names",
  "contacts",
  "identifiers",
  "addresses",
  "places",
  "schools",
  "employers",
  "ages",
  "dates",
];

/** The group each category belongs to. */
export const GROUP_OF_CATEGORY: Readonly<Record<DetailCategory, DetailGroup>> = {
  custom: "custom",
  name: "names",
  email: "contacts",
  phone: "contacts",
  "card-number": "identifiers",
  "government-id": "identifiers",
  "bank-account": "identifiers",
  "ip-address": "identifiers",
  "health-id": "identifiers",
  "crypto-wallet": "identifiers",
  "device-id": "identifiers",
  "profile-link": "contacts",
  "secret-key": "identifiers",
  "street-address": "addresses",
  postcode: "addresses",
  place: "places",
  school: "schools",
  employer: "employers",
  age: "ages",
  date: "dates",
  year: "dates",
};
