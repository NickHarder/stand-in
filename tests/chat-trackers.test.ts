/**
 * Keeping chats from trackers: the blocking rules name session recorders and ad pixels, act only
 * on requests a chat site makes, never on a page load or a sign-in frame, and the plain tab
 * title is each chat site's own name.
 */
import { describe, expect, it } from "vitest";

import {
  AD_PIXEL_ADDRESSES,
  CHAT_TRACKER_RULES,
  plainTitleFor,
  SESSION_RECORDER_HOSTS,
  TRACKER_GUARDED_HOSTS,
  trackerLine,
} from "../src/core/chat-trackers.ts";
import { CHAT_SITES } from "../src/sites.ts";

describe("the tracker rules", () => {
  it("block the session recorders the research found reading prompts", () => {
    expect(SESSION_RECORDER_HOSTS).toEqual(
      expect.arrayContaining(["clarity.ms", "hotjar.com", "fullstory.com", "logrocket.io"]),
    );
    expect(AD_PIXEL_ADDRESSES).toEqual(
      expect.arrayContaining([
        "||connect.facebook.net^",
        "||facebook.com/tr^",
        "||doubleclick.net^",
      ]),
    );
  });

  it("act only on requests from chat sites, every chat site Stand-In works on among them", () => {
    for (const site of CHAT_SITES) expect(TRACKER_GUARDED_HOSTS).toContain(site.host);
    for (const rule of CHAT_TRACKER_RULES) {
      expect(rule.action.type).toBe("block");
      expect(rule.condition.initiatorDomains).toEqual(TRACKER_GUARDED_HOSTS);
      expect(rule.condition.resourceTypes).not.toContain("main_frame");
    }
  });

  it("leave frames alone for ad pixels, where a sign-in may open, and number every rule once", () => {
    const pixelRules = CHAT_TRACKER_RULES.filter((rule) => rule.condition.urlFilter !== undefined);
    expect(pixelRules).toHaveLength(AD_PIXEL_ADDRESSES.length);
    for (const rule of pixelRules) expect(rule.condition.resourceTypes).not.toContain("sub_frame");
    const recorderRule = CHAT_TRACKER_RULES.find((rule) => rule.condition.requestDomains);
    expect(recorderRule?.condition.requestDomains).toEqual(SESSION_RECORDER_HOSTS);
    const ids = CHAT_TRACKER_RULES.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Math.min(...ids)).toBe(1);
  });
});

describe("the plain tab title", () => {
  it("is the chat site's own name, on every site Stand-In works on", () => {
    for (const site of CHAT_SITES) expect(plainTitleFor(site.host)).toBe(site.name);
    expect(plainTitleFor("chatgpt.com")).toBe("ChatGPT");
    expect(plainTitleFor("www.perplexity.ai")).toBe("Perplexity");
    expect(plainTitleFor("example.com")).toBe("Chat");
  });
});

describe("the popup's line on trackers", () => {
  it("counts what was blocked lately, and says when blocking is off", () => {
    expect(trackerLine(true, 0)).toBe("No trackers tried to load here lately.");
    expect(trackerLine(true, 1)).toBe("1 tracker blocked here lately.");
    expect(trackerLine(true, 4)).toBe("4 trackers blocked here lately.");
    expect(trackerLine(false, 4)).toBe("Tracker blocking is off in the settings.");
  });
});
