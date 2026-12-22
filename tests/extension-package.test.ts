/**
 * The extension's package holds together: the manifest names every chat site the code knows and no
 * other, its description is the brand guide's summary word for word, the icon follows the family's
 * template, and the settings read back safely from anything stored.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { CHAT_TRACKER_RULESET_ID } from "../src/core/chat-trackers.ts";
import { DEFAULT_SETTINGS, modeForSite, settingsFrom, withSiteMode } from "../src/settings.ts";
import { CHAT_SITE_NAMES, CHAT_SITES, chatSiteOf } from "../src/sites.ts";

/** The source folder. */
const SOURCE_FOLDER = join(import.meta.dirname, "..", "src");

/** The manifest as written. */
const manifest = JSON.parse(readFileSync(join(SOURCE_FOLDER, "manifest.json"), "utf8")) as {
  description: string;
  permissions: string[];
  host_permissions?: string[];
  content_scripts: Array<{ matches: string[]; js: string[]; world?: string; run_at: string }>;
  declarative_net_request: {
    rule_resources: Array<{ id: string; path: string; enabled: boolean }>;
  };
};

describe("the manifest", () => {
  it("runs its scripts on exactly the chat sites the code knows", () => {
    for (const script of manifest.content_scripts) {
      expect(script.matches).toEqual(CHAT_SITES.map((site) => `https://${site.host}/*`));
    }
  });

  it("guards the title from the page's own world, before the page's scripts run", () => {
    const guard = manifest.content_scripts.find((script) => script.js.includes("title-guard.js"));
    expect(guard?.world).toBe("MAIN");
    expect(guard?.run_at).toBe("document_start");
  });

  it("carries the tracker rules, on from install", () => {
    expect(manifest.declarative_net_request.rule_resources).toEqual([
      { id: CHAT_TRACKER_RULESET_ID, enabled: true, path: "tracker-rules.json" },
    ]);
  });

  it("asks for storage, the right-click menu, blocking and the open tab alone, and no host beyond the chat sites", () => {
    expect(manifest.permissions).toEqual([
      "storage",
      "contextMenus",
      "declarativeNetRequest",
      "activeTab",
    ]);
    expect(manifest.host_permissions).toBeUndefined();
  });

  it("carries the brand guide's summary, within the store's 132 characters", () => {
    expect(manifest.description).toBe(
      "Swaps your name, age and contact details for stand-ins before your message goes to a chatbot. Nothing leaves your browser.",
    );
    expect(manifest.description.length).toBeLessThanOrEqual(132);
  });
});

describe("the icon", () => {
  it("is the family's 96-pixel plum tile with 16 pixels clear", () => {
    const svg = readFileSync(join(SOURCE_FOLDER, "icons", "icon.svg"), "utf8");
    expect(svg).toContain('<rect x="16" y="16" width="96" height="96" rx="22" fill="#5b2a6e"/>');
    expect(svg).toContain("#c9a3e6");
  });
});

describe("the settings", () => {
  it("fall back to Preview everywhere from nothing or from junk", () => {
    expect(settingsFrom(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(
      settingsFrom({
        defaultMode: "loud",
        siteModes: { "claude.ai": "sideways" },
        groupsTurnedOff: ["names", "x"],
      }),
    ).toEqual({
      ...DEFAULT_SETTINGS,
      groupsTurnedOff: ["names"],
    });
  });

  it("check typing from install, until the person turns it off", () => {
    expect(DEFAULT_SETTINGS.checkWhileTyping).toBe(true);
    expect(settingsFrom({ checkWhileTyping: false }).checkWhileTyping).toBe(false);
    expect(settingsFrom({ checkWhileTyping: "no" }).checkWhileTyping).toBe(true);
  });

  it("keep chats from trackers from install, until the person turns either part off", () => {
    expect(DEFAULT_SETTINGS.plainTabTitles).toBe(true);
    expect(DEFAULT_SETTINGS.blockChatTrackers).toBe(true);
    const turnedOff = settingsFrom({ plainTabTitles: false, blockChatTrackers: false });
    expect(turnedOff.plainTabTitles).toBe(false);
    expect(turnedOff.blockChatTrackers).toBe(false);
    expect(settingsFrom({ plainTabTitles: "no" }).plainTabTitles).toBe(true);
  });

  it("let one site have its own mode", () => {
    const settings = withSiteMode(DEFAULT_SETTINGS, "claude.ai", "auto");
    expect(modeForSite(settings, "claude.ai")).toBe("auto");
    expect(modeForSite(settings, "chatgpt.com")).toBe("preview");
  });

  it("know a chat site by its address", () => {
    expect(chatSiteOf("https://gemini.google.com/app/123")?.name).toBe("Gemini");
    expect(chatSiteOf("https://copilot.microsoft.com/chats/1")?.name).toBe("Copilot");
    expect(chatSiteOf("https://copilot.com/")?.name).toBe("Copilot");
    expect(CHAT_SITE_NAMES).toEqual(["ChatGPT", "Claude", "Gemini", "Copilot", "Perplexity"]);
    expect(chatSiteOf("https://example.com/")).toBeUndefined();
    expect(chatSiteOf("not a url")).toBeUndefined();
  });
});
