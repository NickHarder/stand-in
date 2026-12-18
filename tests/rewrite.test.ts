/**
 * The rewriter end to end on plain text: what each detector finds, the rung it starts at, the
 * combination rule, the question rule, and the text that comes out.
 */
import { describe, expect, it } from "vitest";

import { applyChanges, COMBINATION_NOTE, findChanges, QUESTION_NOTE } from "../src/core/rewrite.ts";
import { StandInVault } from "../src/core/stand-ins.ts";

/** The text a paste becomes with every change at its chosen rung. */
function rewritten(text: string, vault?: StandInVault): string {
  return applyChanges(text, findChanges(text, vault ? { vault } : {}));
}

describe("the plan's worked example", () => {
  it("generalises the school and the year, and drops the tier once four details combine", () => {
    const text =
      "I am writing a book and I am a law student at University of Michigan graduating in 2028.";
    expect(rewritten(text)).toBe(
      "I am writing a book and I am a law student at a law school graduating in the late 2020s.",
    );
    const school = findChanges(text).find((change) => change.category === "school");
    expect(school?.ladder).toEqual([
      "University of Michigan",
      "a top law school",
      "a law school",
      "a university",
    ]);
    expect(school?.note).toBe(COMBINATION_NOTE);
  });

  it("keeps the tier when the school stands alone", () => {
    expect(rewritten("I study at the University of Michigan.")).toBe(
      "I study at a top university.",
    );
  });
});

describe("names", () => {
  it("swaps a full name for Jane Doe and a later first name for Jane", () => {
    expect(rewritten("Sarah Lee asked me to review it. Sarah wants it by Friday.")).toBe(
      "Jane Doe asked me to review it. Jane wants it by Friday.",
    );
  });

  it("gives a man's name a man's stand-in and keeps a family's surname", () => {
    expect(rewritten("Sarah Lee and Tom Lee are moving.")).toBe(
      "Jane Doe and John Doe are moving.",
    );
  });

  it("swaps a surname after a title", () => {
    expect(rewritten("I saw Dr. Patel yesterday.")).toBe("I saw Dr. Doe yesterday.");
  });

  it("leaves a first name that is a word unless the text says it is a person", () => {
    expect(rewritten("Will you help me with this?")).toBe("Will you help me with this?");
    expect(rewritten("My friend Will said hi.")).toBe("My friend John said hi.");
    expect(rewritten("Grace under pressure matters.")).toBe("Grace under pressure matters.");
  });

  it("leaves months and stand-ins alone", () => {
    expect(rewritten("In April I met Jane Doe.")).toBe("In April I met Jane Doe.");
  });

  it("keeps one stand-in per person across pastes through the vault", () => {
    const vault = new StandInVault();
    expect(rewritten("Ask Priya Shah.", vault)).toBe("Ask Jane Doe.");
    expect(rewritten("Priya replied.", vault)).toBe("Jane replied.");
    expect(vault.restorations()).toContainEqual({ standIn: "Jane Doe", original: "Priya Shah" });
  });
});

describe("contacts and identifiers", () => {
  it("swaps emails and phone numbers for example ones", () => {
    expect(rewritten("Email sarah.lee@gmail.com or call (734) 555-2381.")).toBe(
      "Email jane.doe@example.com or call (555) 555-0100.",
    );
  });

  it("swaps a card number only when it passes the Luhn check", () => {
    expect(rewritten("Card 4111 1111 1111 1111 declined.")).toBe("Card [card number] declined.");
    expect(rewritten("Order 4111 1111 1111 1112 shipped.")).toBe(
      "Order 4111 1111 1111 1112 shipped.",
    );
  });

  it("swaps an SSN, an IBAN, an IP address and an API key", () => {
    expect(rewritten("SSN 123-45-6789")).toBe("SSN [SSN]");
    expect(rewritten("IBAN GB82 WEST 1234 5698 7654 32")).toBe("IBAN [IBAN]");
    expect(rewritten("server 192.168.10.24 is down")).toBe("server [IP address] is down");
    expect(rewritten("key sk-proj-abcdefghijklmnopqrstuvwx123")).toBe("key [API key]");
  });
});

describe("addresses and places", () => {
  it("drops the street and the postcode and keeps the town for the place ladder", () => {
    expect(rewritten("Send it to 12 Elm Street, Leeds LS6 2AB please.")).toBe(
      "Send it to England please.",
    );
  });

  it("generalises a city to its region, keeping the region named after it", () => {
    expect(rewritten("I live in Ann Arbor, Michigan.")).toBe("I live in Michigan.");
    expect(rewritten("We moved to Portland, Maine last year.")).toBe(
      "We moved to Maine last year.",
    );
  });

  it("drops a ZIP code after a state, and reads the town by the state's code", () => {
    expect(rewritten("Ann Arbor, MI 48104")).toBe("Michigan");
  });

  it("does not read a word as a place without a strong cue", () => {
    expect(rewritten("Reading is fun.")).toBe("Reading is fun.");
    expect(rewritten("I grew up in Reading.")).toBe("I grew up in England.");
  });

  it("keeps a place the question is about", () => {
    const text = "What can I do near Troy this weekend?";
    const changes = findChanges(text);
    expect(applyChanges(text, changes)).toBe(text);
    expect(changes[0]?.note).toBe(QUESTION_NOTE);
    expect(changes[0]?.onLevel).toBe(1);
  });
});

describe("ages, dates and years", () => {
  it("bands an age the way it is written", () => {
    expect(rewritten("I'm 34 and tired.")).toBe("I'm in my early 30s and tired.");
    expect(rewritten("My mom is 67 years old.")).toBe("My mom is in her late 60s.");
    expect(rewritten("She is a 34-year-old nurse.")).toBe("She is an early-30s nurse.");
    expect(rewritten("Im 16F and need advice")).toBe("Im F, late teens and need advice");
    expect(rewritten("Hi, I'm Sarah Lee, 34, a nurse.")).toBe(
      "Hi, I'm Jane Doe, early 30s, a nurse.",
    );
  });

  it("bands a family member's age written in brackets or between commas", () => {
    expect(rewritten("My son Diego (8) has ADHD.")).toBe("My son John (5 to 9) has ADHD.");
    expect(rewritten("My kids, Diego (8) and Lucia (14), fight.")).toBe(
      "My kids, John (5 to 9) and Jane (early teens), fight.",
    );
    expect(rewritten("My daughter, 12, wants a phone.")).toBe(
      "My daughter, 10 to 12, wants a phone.",
    );
  });

  it("leaves a number in brackets that is not about a person", () => {
    expect(rewritten("See Section (2) of the lease.")).toBe("See Section (2) of the lease.");
    expect(rewritten("Step (3) failed twice.")).toBe("Step (3) failed twice.");
  });

  it("does not read minutes, money or small numbers as ages", () => {
    expect(rewritten("I'm 5 minutes away.")).toBe("I'm 5 minutes away.");
    expect(rewritten("I'm 20% done.")).toBe("I'm 20% done.");
  });

  it("generalises a date to its month and a birth date to part of its decade", () => {
    expect(rewritten("The meeting was on 3 June 2024.")).toBe("The meeting was in June 2024.");
    expect(rewritten("I was born on March 14, 1987.")).toBe("I was born in the late 1980s.");
  });

  it("generalises a year only where it is a fact about the person", () => {
    expect(rewritten("I graduated in 2015.")).toBe("I graduated in the mid 2010s.");
    expect(rewritten("The 2015 report is long.")).toBe("The 2015 report is long.");
  });
});

describe("employers", () => {
  it("generalises an employer only where the text is about work", () => {
    expect(rewritten("I work at Deloitte.")).toBe("I work at a large consulting firm.");
    expect(rewritten("I bought an Apple pie.")).toBe("I bought an Apple pie.");
  });
});

describe("settings", () => {
  it("leaves a group the person turned off", () => {
    const text = "I'm 34 and live in Ann Arbor, Michigan.";
    const changes = findChanges(text, { groupsTurnedOff: new Set(["ages"]) });
    expect(applyChanges(text, changes)).toBe("I'm 34 and live in Michigan.");
  });
});

describe("stand-ins are not spent on words other detectors claim", () => {
  it("gives the first real person Jane Doe even after a town named like a person", () => {
    expect(rewritten("I live in Ann Arbor, Michigan with my roommate Priya Shah.")).toBe(
      "I live in Michigan with my roommate Jane Doe.",
    );
  });
});

describe("code and requests", () => {
  it("changes only hard identifiers in code", () => {
    expect(rewritten("Fix this SQL: SELECT name FROM users WHERE created_at > '2024-01-01';")).toBe(
      "Fix this SQL: SELECT name FROM users WHERE created_at > '2024-01-01';",
    );
    expect(
      rewritten(
        "```\nOPENAI_KEY = 'sk-proj-abcdefghijklmnopqrstuvwx123'\nowner = 'Sarah Lee'\n```",
      ),
    ).toBe("```\nOPENAI_KEY = '[API key]'\nowner = 'Sarah Lee'\n```");
  });

  it("keeps the employer a request is about", () => {
    const text = "Write a cover letter for a product role at Stripe.";
    expect(rewritten(text)).toBe(text);
  });
});

describe("a text checked again", () => {
  it("keeps the stand-ins it already holds", () => {
    const vault = new StandInVault();
    const once = rewritten(
      "Hi, I'm Maria Gonzalez, 34. Email maria.gonzalez@gmail.com or call (208) 555-0143.",
      vault,
    );
    expect(findChanges(once, { vault })).toEqual([]);
  });
});
