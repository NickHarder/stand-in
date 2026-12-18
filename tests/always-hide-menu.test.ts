/**
 * The right-click menu: each item names a kind, and a selection becomes an entry of that kind,
 * tidied of the spaces and stray punctuation a selection drags along; a selection that cannot be
 * an entry adds nothing.
 */
import { describe, expect, it } from "vitest";

import {
  ALWAYS_HIDE_MENU_ITEMS,
  listWithSelection,
  termFromSelection,
} from "../src/core/always-hide-menu.ts";
import type { CustomTerm } from "../src/core/custom-terms.ts";

describe("the right-click menu", () => {
  it("offers one item for every kind, under one parent that quotes the selection", () => {
    const [parent, ...kinds] = ALWAYS_HIDE_MENU_ITEMS;
    expect(parent?.title).toBe("Always hide “%s”");
    expect(kinds.map((item) => item.title)).toEqual([
      "As a name",
      "As a health condition",
      "As a workplace",
      "As a place",
      "As something else",
    ]);
    expect(kinds.every((item) => item.parentId === parent?.id)).toBe(true);
  });

  it("turns a selection into an entry of the item's kind", () => {
    expect(termFromSelection("  Zephyrine\n Okonkwo, ", "always-hide-name")).toEqual({
      text: "Zephyrine Okonkwo",
      kind: "name",
      replacement: "",
    });
    expect(termFromSelection("“Riverbend Clinic.”", "always-hide-workplace")).toEqual({
      text: "Riverbend Clinic",
      kind: "workplace",
      replacement: "",
    });
  });

  it("adds nothing for an empty or too long selection, or an item it does not know", () => {
    expect(termFromSelection(" ... ", "always-hide-other")).toBeUndefined();
    expect(termFromSelection("x".repeat(81), "always-hide-other")).toBeUndefined();
    expect(termFromSelection("Bluebell", "always-hide")).toBeUndefined();
    expect(termFromSelection("Bluebell", "something-else")).toBeUndefined();
  });

  it("puts the entry on the list, in place of one with the same words", () => {
    const list: CustomTerm[] = [{ text: "bluebell", kind: "other", replacement: "my dog" }];
    expect(listWithSelection(list, "Bluebell", "always-hide-name")).toEqual([
      { text: "Bluebell", kind: "name", replacement: "" },
    ]);
    expect(listWithSelection(list, "", "always-hide-name")).toBeUndefined();
  });
});
