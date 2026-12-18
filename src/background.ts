/**
 * The service worker: it opens the welcome page on a first install, and keeps the toolbar icon
 * honest about the tab it is on: an "off" badge on a chat site where pastes go through untouched.
 *
 * It reads the settings and the active tab's address, and sends nothing anywhere.
 */
import { loadSettings, modeForSite, SETTINGS_KEY } from "./settings.ts";
import { chatSiteOf } from "./sites.ts";

/** The badge on a chat site where Stand-In is off. */
const OFF_BADGE_TEXT = "off";

/** The badge's colour, the family's muted grey. */
const OFF_BADGE_COLOUR = "#6b6f7b";

/** Draw the badge for one tab. */
async function drawBadgeForTab(tabId: number, url: string | undefined): Promise<void> {
  const site = chatSiteOf(url);
  const settings = await loadSettings();
  const isOff = site !== undefined && modeForSite(settings, site.host) === "off";
  await chrome.action.setBadgeBackgroundColor({ tabId, color: OFF_BADGE_COLOUR });
  await chrome.action.setBadgeText({ tabId, text: isOff ? OFF_BADGE_TEXT : "" });
  await chrome.action.setTitle({
    tabId,
    title: isOff ? `Stand-In is off on ${site.name}` : "Stand-In",
  });
}

/** Draw the badge for every open tab. */
async function drawEveryBadge(): Promise<void> {
  const tabs = await chrome.tabs.query({});
  await Promise.all(
    tabs.map((tab) => (tab.id === undefined ? undefined : drawBadgeForTab(tab.id, tab.url))),
  );
}

/** Log a failure; pastes are unaffected. */
function noteFailure(error: unknown): void {
  console.error("Stand-In could not draw its toolbar badge:", error);
}

chrome.runtime.onInstalled.addListener((details) => {
  drawEveryBadge().catch(noteFailure);
  if (details.reason === "install") {
    chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") }).catch(noteFailure);
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url !== undefined || changeInfo.status === "complete") {
    drawBadgeForTab(tabId, tab.url).catch(noteFailure);
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes[SETTINGS_KEY]) {
    drawEveryBadge().catch(noteFailure);
  }
});
