/**
 * How much of what is marked in `marked-messages.ts` is found, and that nothing else is changed.
 * The floors are what was measured when the rules last changed: raise them with the rules.
 */
import { describe, expect, it } from "vitest";

import { applyChanges, findChanges } from "../src/core/rewrite.ts";
import { HELD_OUT_MESSAGES, WORKED_ON_MESSAGES } from "./marked-messages.ts";

/** The fewest marked details each set has to have changed. */
const WORKED_ON_FLOOR = 106;
const HELD_OUT_FLOOR = 49;

/** A marked message's plain text, and where its marks were. */
function unmarked(marked: string): { text: string; marks: Array<[start: number, end: number]> } {
  const marks: Array<[number, number]> = [];
  let text = "";
  for (const part of marked.split(/(\[\[.*?\]\])/s)) {
    if (!part.startsWith("[[")) {
      text += part;
      continue;
    }
    const detail = part.slice(2, -2);
    marks.push([text.length, text.length + detail.length]);
    text += detail;
  }
  return { text, marks };
}

/** The marks a message has, how many were changed whole, and the changes outside all of them. */
function measured(marked: string): { caught: number; falseAlarms: string[] } {
  const { text, marks } = unmarked(marked);
  const changes = findChanges(text).filter((change) => applyChanges(text, [change]) !== text);
  const isChanged = (index: number): boolean =>
    changes.some((change) => change.startIndex <= index && index < change.endIndex);
  const caught = marks.filter(([start, end]) =>
    [...text.slice(start, end)].every(
      (character, offset) => !/[\p{L}\d]/u.test(character) || isChanged(start + offset),
    ),
  );
  const falseAlarms = changes
    .filter(
      (change) => !marks.some(([start, end]) => change.startIndex < end && start < change.endIndex),
    )
    .map((change) => `${text.slice(change.startIndex, change.endIndex)} in: ${text}`);
  return { caught: caught.length, falseAlarms };
}

describe.each([
  { set: "worked on", messages: WORKED_ON_MESSAGES, floor: WORKED_ON_FLOOR },
  { set: "held out", messages: HELD_OUT_MESSAGES, floor: HELD_OUT_FLOOR },
])("the messages $set", ({ messages, floor }) => {
  const results = messages.map(measured);

  it("have nearly every marked detail changed", () => {
    expect(results.reduce((sum, result) => sum + result.caught, 0)).toBeGreaterThanOrEqual(floor);
  });

  it("have nothing else changed", () => {
    expect(results.flatMap((result) => result.falseAlarms)).toEqual([]);
  });
});
