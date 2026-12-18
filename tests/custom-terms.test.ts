/**
 * The person's own list: entries are found as whole words whatever their case, become their own
 * replacement or their kind's default (a name a stand-in), win over the rules, and are read back
 * safely from storage.
 */
import { describe, expect, it } from "vitest";

import { type CustomTerm, customTermsFrom, withCustomTerm } from "../src/core/custom-terms.ts";
import { applyChanges, findChanges } from "../src/core/rewrite.ts";
import { StandInVault } from "../src/core/stand-ins.ts";

/** The text with the list's changes made. */
function rewritten(text: string, customTerms: readonly CustomTerm[]): string {
  return applyChanges(text, findChanges(text, { customTerms }));
}

describe("the person's own list", () => {
  it("swaps a name the rules do not know for a stand-in, every time it appears", () => {
    const list: CustomTerm[] = [{ text: "Zephyrine Okonkwo", kind: "name", replacement: "" }];
    expect(rewritten("I'm zephyrine okonkwo. Zephyrine Okonkwo signs here.", list)).toBe(
      "I'm Alex Doe. Alex Doe signs here.",
    );
  });

  it("hides a condition, a workplace and anything else by its kind, or by its own replacement", () => {
    const list: CustomTerm[] = [
      { text: "Ehlers-Danlos syndrome", kind: "health", replacement: "" },
      { text: "Riverbend Clinic", kind: "workplace", replacement: "" },
      { text: "Bluebell", kind: "other", replacement: "my dog" },
      { text: "Project Lark", kind: "other", replacement: "" },
    ];
    expect(
      rewritten(
        "I have Ehlers-Danlos syndrome, work at Riverbend Clinic, walk Bluebell and lead Project Lark.",
        list,
      ),
    ).toBe("I have a health condition, work at my workplace, walk my dog and lead [private].");
  });

  it("matches whole words only, and leaves the rest of the text to the rules", () => {
    const list: CustomTerm[] = [{ text: "Ash", kind: "name", replacement: "" }];
    expect(rewritten("The ashtray is full. Ash drove.", list)).toBe(
      "The ashtray is full. Alex drove.",
    );
  });

  it("is changed even in code and in the sentence that asks the question", () => {
    const list: CustomTerm[] = [{ text: "Riverbend", kind: "place", replacement: "" }];
    expect(rewritten("Plan a day trip in Riverbend. `town = 'Riverbend'`", list)).toBe(
      "Plan a day trip in a place. `town = 'a place'`",
    );
  });

  it("reads a stored list safely: no blanks, no repeats, no unknown kinds", () => {
    expect(
      customTermsFrom([
        { text: "  Bluebell ", kind: "other", replacement: " my dog " },
        { text: "bluebell", kind: "name" },
        { text: "", kind: "name" },
        { text: "Lark", kind: "spaceship" },
        "junk",
      ]),
    ).toEqual([
      { text: "Bluebell", kind: "other", replacement: "my dog" },
      { text: "Lark", kind: "other", replacement: "" },
    ]);
    expect(customTermsFrom("junk")).toEqual([]);
  });

  it("adds an entry, or puts it in place of one with the same text", () => {
    const list = withCustomTerm([{ text: "Lark", kind: "other", replacement: "" }], {
      text: "lark ",
      kind: "place",
      replacement: "",
    });
    expect(list).toEqual([{ text: "lark", kind: "place", replacement: "" }]);
  });

  it("keeps a name's stand-in across the tab's other pastes", () => {
    const vault = new StandInVault();
    const list: CustomTerm[] = [{ text: "Zephyrine", kind: "name", replacement: "" }];
    const first = applyChanges("Zephyrine", findChanges("Zephyrine", { vault, customTerms: list }));
    const second = applyChanges(
      "Ask Zephyrine.",
      findChanges("Ask Zephyrine.", { vault, customTerms: list }),
    );
    expect(second).toBe(`Ask ${first}.`);
  });
});
