/**
 * The toolbar popup: on a chat site, the paste mode for that site, one line on what it does, and
 * the family's links; elsewhere, one line on where Stand-In works.
 */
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
  off: "Pastes go in as you copied them.",
  preview: "Paste as usual. You check the changes first.",
  auto: "Pastes go in changed. Undo is one click.",
};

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
