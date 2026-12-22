/**
 * The toolbar popup: on a chat site, the paste mode for that site, one line on what it does, and
 * how many trackers were blocked on the tab lately, and the family's links; elsewhere, one line on where Stand-In works.
 */
import { CHAT_CHECK_QUESTION, type ChatCheckAnswer, chatWarningFor } from "./core/chat-check.ts";
import { trackerLine } from "./core/chat-trackers.ts";
import {
  loadSettings,
  modeForSite,
  type PasteMode,
  saveSettings,
  withSiteMode,
} from "./settings.ts";
import { chatSiteOf } from "./sites.ts";

/** One line on what each mode does, at most a line, as the brand guide asks. */
const MODE_HINTS: Readonly<Record<PasteMode, string>> = {
  off: "What you paste and type goes in as it is.",
  preview: "You see each change before it goes in.",
  auto: "Pastes go in changed. Undo is one click.",
};

/**
 * Say how many trackers were blocked on a tab. Chrome keeps the rules it matched for a few
 * minutes, and shows them for the tab whose toolbar button opened this popup.
 */
async function drawTrackers(tabId: number, isBlocking: boolean): Promise<void> {
  const line = document.getElementById("trackers");
  if (!line) return;
  const matched = isBlocking
    ? await chrome.declarativeNetRequest.getMatchedRules({ tabId })
    : { rulesMatchedInfo: [] };
  line.textContent = trackerLine(isBlocking, matched.rulesMatchedInfo.length);
}

/** Say so when the tab is not being checked, with a way to put it right. */
async function drawWarning(tabId: number): Promise<void> {
  const answer = await chrome.tabs
    .sendMessage<string, ChatCheckAnswer | undefined>(tabId, CHAT_CHECK_QUESTION)
    .catch(() => undefined);
  const warning = chatWarningFor(answer);
  const line = document.getElementById("warning");
  const reload = document.getElementById("reload");
  if (!warning || !line || !reload) return;
  const words = document.getElementById("warning-text");
  if (words) words.textContent = warning.text;
  line.hidden = false;
  reload.hidden = !warning.offersReload;
  reload.addEventListener("click", async () => {
    await chrome.tabs.reload(tabId);
    window.close();
  });
}

/** Draw the mode buttons and the hint for a mode. */
function drawMode(mode: PasteMode): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>(".modes button")) {
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  }
  const hint = document.getElementById("hint");
  if (hint) hint.textContent = MODE_HINTS[mode];
}

/** Read the active tab and the settings, and draw the popup. */
async function main(): Promise<void> {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const site = chatSiteOf(activeTab?.url);
  const onAChat = document.getElementById("on-a-chat");
  const notAChat = document.getElementById("not-a-chat");
  if (!site) {
    notAChat?.removeAttribute("hidden");
    return;
  }
  onAChat?.removeAttribute("hidden");
  const label = document.getElementById("site-label");
  if (label) label.textContent = `On ${site.name}`;
  const settings = await loadSettings();
  drawMode(modeForSite(settings, site.host));
  if (activeTab?.id !== undefined) {
    drawWarning(activeTab.id).catch((error: unknown) =>
      console.error("Stand-In could not ask the tab whether it is checked:", error),
    );
    drawTrackers(activeTab.id, settings.blockChatTrackers).catch((error: unknown) =>
      console.error("Stand-In could not count the trackers blocked:", error),
    );
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>(".modes button")) {
    button.addEventListener("click", async () => {
      const mode = button.dataset.mode as PasteMode;
      const latest = await loadSettings();
      await saveSettings(withSiteMode(latest, site.host, mode));
      drawMode(mode);
    });
  }
}

main().catch((error: unknown) => console.error("Stand-In's popup could not start:", error));
