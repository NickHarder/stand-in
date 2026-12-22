/** Details typed in haste or written out in words, and the look-alikes to leave alone. */
import { describe, expect, it } from "vitest";

import { applyChanges, findChanges } from "../src/core/rewrite.ts";

/** The text a message becomes with every change at its chosen rung. */
function rewritten(text: string): string {
  return applyChanges(text, findChanges(text));
}

describe("details without capitals or digits", () => {
  it.each([
    ["my name is xiaoting zhao and i need help", "my name is Alex Doe and i need help"],
    ["hi im priyanka, imogen's friend", "hi im Jane, imogen's friend"],
    ["my sister imogen left. imogen's car is here", "my sister Jane left. Jane's car is here"],
    ["dr. okafor called", "dr. Doe called"],
    ["i live in boulder and climb", "i live in Colorado and climb"],
    [
      "We moved. There are good schools in Boulder.",
      "We moved. There are good schools in Colorado.",
    ],
    ["I live at 4th and Main.", "I live at [street corner]."],
    ["I'm forty-two and tired.", "I'm in my early 40s and tired."],
    ["My daughter is seven years old.", "My daughter is 5 to 9 years old."],
    ["I have a six-year-old son.", "I have a 5-to-9-year-old son."],
    ["male, 41, chest pain", "male, early 40s, chest pain"],
    ["i work at target and i'm tired", "i work at a large retailer and i'm tired"],
    ["She studies nursing at Marquette.", "She studies nursing at a school."],
  ])("%j", (text, expected) => {
    expect(rewritten(text)).toBe(expected);
  });
});

describe("look-alikes", () => {
  it.each([
    "vivo en un apartamento",
    "explain it like i'm a five year old",
    "Explain gravity to a five year old.",
    "ms word keeps crashing and it takes 5 ms in total",
    "my name is spelled wrong on the form",
    "call me crazy, but i like it",
    "What changed for IKEA pencils?",
    "Her best grades are in Reading and Math.",
    "Give me the top 5 burger places in Chicago",
    "meet me on the 4th and bring snacks",
  ])("leaves %j as written", (text) => {
    expect(rewritten(text)).toBe(text);
  });
});

describe("long runs", () => {
  it("cost little more for forty thousand blank lines", () => {
    findChanges("warm up");
    const startedAt = performance.now();
    findChanges("\n".repeat(40_000));
    expect(performance.now() - startedAt).toBeLessThan(500);
  });
});

describe("workplaces and schools that hold a name or a town", () => {
  it.each([
    ["I do the books for Henderson Plumbing.", "I do the books for a company."],
    ["I attend Wayne State.", "I attend a university."],
    ["I work in Leeds City Council.", "I work in a local council."],
    ["Mi número es 612 345 678.", "Mi número es (555) 555-0100."],
    ["Llámame al 612 345 678", "Llámame al (555) 555-0100"],
    ["Sabine kommt morgen.", "Jane kommt morgen."],
    ["Ella is my daughter.", "Jane is my daughter."],
  ])("%j", (text, expected) => {
    expect(rewritten(text)).toBe(expected);
  });
});

describe("words that are names elsewhere", () => {
  it.each([
    "I work for Dad on weekends.",
    "Der Händler hat nicht geantwortet.",
    "Regen macht mich müde.",
    "El director no responde.",
    "Él gana más que yo.",
    "Ella vive aquí.",
    "Mon chef crie. Elle part demain.",
    "Wat moet ik doen?",
    "Merci!",
    "The City Council meets on Monday.",
  ])("leaves %j as written", (text) => {
    expect(rewritten(text)).toBe(text);
  });
});
