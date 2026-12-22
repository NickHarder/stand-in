/**
 * The service worker: it opens the welcome page on a first install, keeps the toolbar icon
 * honest about the tab it is on (an "off" badge on a chat site where pastes go through untouched),
 * runs the right-click menu that puts a selected word on the private list, and turns the blocking
 * of session recorders and ad pixels on chat sites on or off to match the settings.
 *
 * It reads the settings and the active tab's address, writes the private list on this device,
 * and sends nothing anywhere.
 */
import { ALWAYS_HIDE_MENU_ITEMS, listWithSelection } from "./core/always-hide-menu.ts";
import { CHAT_TRACKER_RULESET_ID } from "./core/chat-trackers.ts";
import { loadSettings, modeForSite, SETTINGS_KEY, saveSettings } from "./settings.ts";
import { chatSiteOf } from "./sites.ts";

/** The badge on a chat site where Stand-In is off. */
const OFF_BADGE_TEXT = "off";

/** The badge's colour, the family's muted grey. */
const OFF_BADGE_COLOUR = "#666a76";

/** The badge that says a word went on the list. */
const ADDED_BADGE_TEXT = "✓";

/** How long that badge stays, in milliseconds, before the tab's own badge is drawn again. */
const ADDED_BADGE_MILLISECONDS = 2000;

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

/** Turn the tracker rules on or off to match the settings. */
async function followTrackerSetting(): Promise<void> {
  const settings = await loadSettings();
  await chrome.declarativeNetRequest.updateEnabledRulesets(
    settings.blockChatTrackers
      ? { enableRulesetIds: [CHAT_TRACKER_RULESET_ID] }
      : { disableRulesetIds: [CHAT_TRACKER_RULESET_ID] },
  );
}

/** Log a failure to follow the tracker setting. */
function noteRulesFailure(error: unknown): void {
  console.error("Stand-In could not turn its tracker blocking on or off:", error);
}

/** Make the right-click menu afresh. */
async function makeMenu(): Promise<void> {
  await chrome.contextMenus.removeAll();
  for (const item of ALWAYS_HIDE_MENU_ITEMS) {
    chrome.contextMenus.create({ ...item, contexts: ["selection"] });
  }
}

/** Put a selection on the private list, and say so on the tab's badge for a moment. */
async function addSelection(
  selection: string,
  itemId: string,
  tab?: chrome.tabs.Tab,
): Promise<void> {
  const settings = await loadSettings();
  const customTerms = listWithSelection(settings.customTerms, selection, itemId);
  if (customTerms === undefined) return;
  await saveSettings({ ...settings, customTerms });
  const tabId = tab?.id;
  if (tabId === undefined) return;
  await chrome.action.setBadgeText({ tabId, text: ADDED_BADGE_TEXT });
  await chrome.action.setTitle({ tabId, title: "Added to your private list" });
  setTimeout(() => {
    drawBadgeForTab(tabId, tab?.url).catch(noteFailure);
  }, ADDED_BADGE_MILLISECONDS);
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  addSelection(info.selectionText ?? "", String(info.menuItemId), tab).catch((error: unknown) =>
    console.error("Stand-In could not add the word to the private list:", error),
  );
});

chrome.runtime.onInstalled.addListener((details) => {
  drawEveryBadge().catch(noteFailure);
  followTrackerSetting().catch(noteRulesFailure);
  makeMenu().catch((error: unknown) =>
    console.error("Stand-In could not make its right-click menu:", error),
  );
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
    followTrackerSetting().catch(noteRulesFailure);
  }
});
