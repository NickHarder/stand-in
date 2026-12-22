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

describe("things named after people", () => {
  it.each([
    "My Ford Focus won't start.",
    "I drive a Lincoln Navigator.",
    "a Dell Latitude laptop",
    "Eggs Benedict recipe",
    "How did Napoleon lose at Waterloo?",
    "Which team won the Stanley Cup?",
    "Best trails in the Bay Area",
    "What are some movies with Keanu Reeves?",
    "Retell the story from God's side.",
  ])("leaves %j as written", (text) => {
    expect(rewritten(text)).toBe(text);
  });

  it.each([
    ["My name is Lincoln Ford.", "My name is John Doe."],
    ["My son Homer is ill.", "My son John is ill."],
    ["Chelsea is my sister.", "Jane is my sister."],
    ["I met Priyanka Desai today.", "I met Jane Doe today."],
  ])("still swaps the person in %j", (text, expected) => {
    expect(rewritten(text)).toBe(expected);
  });
});

describe("details written in less usual ways", () => {
  it.each([
    ["hi, oksana here. need help", "oksana"],
    ["Hank and Dolores have been married 50 years.", "Hank"],
    ["The kids are 4 and 9 and they fight all day.", "4 and 9"],
    ["my dad passed away last week, he was 72", "72"],
    ["I'm a sophomore at umass.", "umass"],
    ["I live at 5 Rue de la Paix, 75002 Paris.", "Rue de la Paix"],
    ["Ich wohne in der Hauptstraße 12.", "Hauptstraße 12"],
    ["We opened a shop called Wick & Wild.", "Wild"],
  ])("hides the detail in %j", (text, detail) => {
    expect(rewritten(text)).not.toContain(detail);
  });

  it.each([
    "The invoice from March is still open.",
    "Convert 72 F to Celsius.",
    "The boys are 4 points ahead.",
    "I want to go to eth from btc.",
  ])("leaves %j as written", (text) => {
    expect(rewritten(text)).toBe(text);
  });
});

describe("wrong swaps found in public posts", () => {
  it.each([
    "I live in Arizona.",
    "We moved to Florida last year.",
    "I was born in Venezuela.",
    "I live in Colombia.",
    "The boat is 18 m long.",
    "mide 5,25 m de largo",
    "tenemos 18 máquinas",
    "I ran 50m in ten seconds, 30m from the line",
    "He is an F1 driver.",
    "I HAD NOT SEEN IT AT ANY POINT IN TIME",
    "Ive been tired",
    "My son goes to a Christian school.",
    "I'm a Christian.",
    "The best beaches in Victoria Australia",
    "I used to go to Costco with my parents a lot when I was younger.",
    "When I was a freshman in college, I would go to Walmart and Target like once a week.",
    "When I was in grade 4-5 I went to Chuck-E-Cheeses for my birthday party.",
    "I got the opportunity to go to NYC as part of one of those school trip schemes.",
    "I was livid because my teacher KNEW that I was struggling.",
    "I thought I can just play dumb if they confirm it with Bank B.",
    "I passed by a Chuck E. Cheese and was reminded of it.",
  ])("leaves %j as written", (text) => {
    expect(rewritten(text)).toBe(text);
  });

  it.each([
    ["I live in New York City.", "New York City"],
    ["I live in Florence, Arizona.", "Florence"],
    ["I (34m) need advice", "34m"],
    ["34 m, need advice", "34 m"],
    ["my bf 24m and I fight", "24m"],
    ["My driver's license is F1234567.", "F1234567"],
    ["My friend Christian is ill.", "Christian"],
    ["My teacher KAREN is mean.", "KAREN"],
    ["She goes to Stuyvesant and has exams.", "Stuyvesant"],
    ["PATIENT SARAH LEE IS HERE", "SARAH LEE"],
  ])("still hides the detail in %j", (text, detail) => {
    expect(rewritten(text)).not.toContain(detail);
  });
});
