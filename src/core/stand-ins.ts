/**
 * The vault of stand-ins: who became "Jane Doe", which email became "jane.doe@example.com". It is
 * kept for as long as the chat tab is open, so the same person gets the same stand-in in every
 * paste, and so a reply that names "Jane Doe" can be read back with the real name, if the person
 * asks for that in the settings. It never leaves the tab.
 */

/** Whether a first name is a woman's, a man's, or either. */
export type NameGender = "f" | "m" | "n";

/** The stand-in first names, by gender, in the order they are handed out. */
const STAND_IN_FIRST_NAMES: Readonly<Record<NameGender, readonly string[]>> = {
  f: ["Jane", "Mary", "Anna", "Lucy", "Ella", "Kate", "Nora", "Ruth"],
  m: ["John", "Richard", "Tom", "Paul", "Peter", "Hugh", "Owen", "Neil"],
  n: ["Alex", "Sam", "Robin", "Casey", "Jordan", "Riley", "Drew", "Quinn"],
};

/** The stand-in surnames, in the order they are handed out: "Doe" first, as asked. */
const STAND_IN_SURNAMES: readonly string[] = [
  "Doe",
  "Roe",
  "Poe",
  "Moe",
  "Stone",
  "Gray",
  "Lane",
  "Hart",
];

/** The stand-in email addresses' domain, reserved for examples (RFC 2606). */
const EXAMPLE_DOMAIN = "example.com";

/** How many numbers are kept for fiction: (555) 555-0100 to 555-0199. */
const FICTIONAL_PHONE_COUNT = 100;

/** Lower case, with runs of space as one, for comparing names and identifiers. */
function normalised(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

/** A person's stand-in, as two parts so a later first-name-only mention can be matched. */
interface PersonStandIn {
  readonly realFirstName: string;
  readonly realSurname: string;
  readonly standInFirstName: string;
  readonly standInSurname: string;
}

/** The stand-ins handed out in one tab, and the originals they stand for. */
export class StandInVault {
  /** Every person met, by the real full name (or first name alone) in lower case. */
  private readonly people: PersonStandIn[] = [];
  /** Real surname to stand-in surname, so a family keeps one surname. */
  private readonly surnameStandIns = new Map<string, string>();
  /** Real email, phone or identifier (normalised) to its stand-in. */
  private readonly otherStandIns = new Map<string, string>();
  /** Stand-in to original, for every swap, the people's full and partial names included. */
  private readonly originalsByStandIn = new Map<string, string>();
  /** How many emails and phone numbers have been handed out. */
  private emailCount = 0;
  private phoneCount = 0;
  /** How many identifiers of each label have been handed out. */
  private readonly identifierCounts = new Map<string, number>();
  /** Words of the text being rewritten, which no stand-in may reuse. */
  private wordsToAvoid: ReadonlySet<string> = new Set();

  /** Note the words of a text about to be rewritten, so no stand-in collides with a real name. */
  avoidWordsOf(text: string): void {
    this.wordsToAvoid = new Set(text.toLowerCase().match(/[\p{L}]+/gu) ?? []);
  }

  /** Whether a word is a stand-in already handed out, so it is never swapped again. */
  isStandIn(text: string): boolean {
    return this.originalsByStandIn.has(text);
  }

  /** The first stand-in first name of a gender not yet used and not in the text. */
  private nextFirstName(gender: NameGender): string {
    const used = new Set(this.people.map((person) => person.standInFirstName));
    const pool = STAND_IN_FIRST_NAMES[gender];
    const free = pool.find((name) => !used.has(name) && !this.wordsToAvoid.has(name.toLowerCase()));
    return free ?? `${pool[0] ?? "Alex"} ${this.people.length + 1}`;
  }

  /** The stand-in surname for a real surname: the family's, or the next free one. */
  private surnameFor(realSurname: string): string {
    const key = normalised(realSurname);
    const known = this.surnameStandIns.get(key);
    if (known) {
      return known;
    }
    const used = new Set(this.surnameStandIns.values());
    const free =
      STAND_IN_SURNAMES.find(
        (name) => !used.has(name) && !this.wordsToAvoid.has(name.toLowerCase()),
      ) ?? `Doe-${this.surnameStandIns.size + 1}`;
    this.surnameStandIns.set(key, free);
    return free;
  }

  /** Remember a swap both ways. */
  private remember(standIn: string, original: string): void {
    if (!this.originalsByStandIn.has(standIn)) {
      this.originalsByStandIn.set(standIn, original);
    }
  }

  /**
   * The stand-in for a person named by first name, surname or both (either may be empty). The
   * same person gets the same stand-in; a first name alone matches someone met with a surname.
   */
  standInForPerson(
    realFirstName: string,
    realSurname: string,
    gender: NameGender,
  ): {
    firstName: string;
    surname: string;
  } {
    const firstKey = normalised(realFirstName);
    const surnameKey = normalised(realSurname);
    const sameFullName = this.people.find(
      (person) =>
        normalised(person.realFirstName) === firstKey &&
        normalised(person.realSurname) === surnameKey,
    );
    const sameFirstName =
      surnameKey === ""
        ? this.people.find(
            (person) => firstKey !== "" && normalised(person.realFirstName) === firstKey,
          )
        : undefined;
    const sameSurnameOnly =
      firstKey === ""
        ? this.people.find(
            (person) => surnameKey !== "" && normalised(person.realSurname) === surnameKey,
          )
        : undefined;
    const known = sameFullName ?? sameFirstName ?? sameSurnameOnly;
    if (known) {
      return {
        firstName: firstKey === "" ? "" : known.standInFirstName,
        surname: surnameKey === "" ? "" : known.standInSurname || this.surnameFor(realSurname),
      };
    }
    const standInFirstName = firstKey === "" ? "" : this.nextFirstName(gender);
    const standInSurname = surnameKey === "" ? "" : this.surnameFor(realSurname);
    const person: PersonStandIn = { realFirstName, realSurname, standInFirstName, standInSurname };
    this.people.push(person);
    if (standInFirstName && realFirstName) {
      this.remember(standInFirstName, realFirstName);
    }
    if (standInSurname && realSurname) {
      this.remember(standInSurname, realSurname);
    }
    if (standInFirstName && standInSurname) {
      this.remember(`${standInFirstName} ${standInSurname}`, `${realFirstName} ${realSurname}`);
    }
    return { firstName: standInFirstName, surname: standInSurname };
  }

  /** The stand-in for an email address: jane.doe@example.com, then john.doe@example.com... */
  standInForEmail(email: string): string {
    const key = normalised(email);
    const known = this.otherStandIns.get(key);
    if (known) {
      return known;
    }
    const emailCount = this.emailCount;
    this.emailCount += 1;
    const localParts = ["jane.doe", "john.doe", "alex.roe", "sam.roe"];
    const localPart = localParts[emailCount] ?? `person${emailCount + 1}`;
    const standIn = `${localPart}@${EXAMPLE_DOMAIN}`;
    this.otherStandIns.set(key, standIn);
    this.remember(standIn, email);
    return standIn;
  }

  /** The stand-in for a phone number: (555) 555-0100 and on, numbers kept for fiction. */
  standInForPhone(phone: string): string {
    const key = phone.replace(/\D/g, "");
    const known = this.otherStandIns.get(key);
    if (known) {
      return known;
    }
    const phoneCount = this.phoneCount;
    this.phoneCount += 1;
    const standIn =
      phoneCount < FICTIONAL_PHONE_COUNT
        ? `(555) 555-01${String(phoneCount).padStart(2, "0")}`
        : `[phone number ${phoneCount + 1}]`;
    this.otherStandIns.set(key, standIn);
    this.remember(standIn, phone);
    return standIn;
  }

  /** The stand-in for an identifier: "[card number]", then "[card number 2]"... */
  standInForIdentifier(identifier: string, label: string): string {
    const key = `${label}:${identifier.replace(/\s+/g, "")}`;
    const known = this.otherStandIns.get(key);
    if (known) {
      return known;
    }
    const count = (this.identifierCounts.get(label) ?? 0) + 1;
    this.identifierCounts.set(label, count);
    const standIn = count === 1 ? `[${label}]` : `[${label} ${count}]`;
    this.otherStandIns.set(key, standIn);
    this.remember(standIn, identifier);
    return standIn;
  }

  /** Every stand-in and the original it stands for, longest stand-in first. */
  restorations(): Array<{ standIn: string; original: string }> {
    return [...this.originalsByStandIn.entries()]
      .map(([standIn, original]) => ({ standIn, original }))
      .sort((first, second) => second.standIn.length - first.standIn.length);
  }
}
