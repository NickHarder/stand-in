/**
 * The content script on each chat site: it holds a paste into the message box before the site
 * sees it, rewrites it in the page's memory, and puts in what the person chooses.
 *
 * - Off: the paste goes through untouched.
 * - Preview (the default): the paste is held and the preview panel opens at the caret; Enter
 *   pastes the changed text, Esc cancels, "Paste original" pastes what was copied.
 * - Auto: the changed text goes in at once, and a toast offers Review and Undo for eight seconds.
 *
 * Typing is checked too, unless the site is Off or the setting is (`page/typing-check.ts`): the
 * details are marked in the box as they are typed, and a message sent with details still in it is
 * held for the panel.
 *
 * A paste with nothing to change goes through untouched in every mode, as does a paste of files.
 * Nothing is sent anywhere: the rewriting is rules and lists bundled in this script.
 */

import { type CustomTerm, withCustomTerm } from "./core/custom-terms.ts";
import { anyChangeMade, applyChanges, findChanges, isAlreadyAStandIn } from "./core/rewrite.ts";
import { StandInVault } from "./core/stand-ins.ts";
import { TITLE_GUARD_EVENT, type TitleGuardSignal } from "./core/title-guard-signal.ts";
import type { Change } from "./core/types.ts";
import {
  type Composer,
  composerOf,
  insertIntoComposer,
  OWN_PASTE_MARK,
  restoreSelection,
  type SavedSelection,
  saveSelection,
  selectInsertedText,
} from "./page/composer.ts";
import { PreviewPanel } from "./page/preview-panel.ts";
import { watchReplies } from "./page/replies.ts";
import { startTypingCheck } from "./page/typing-check.ts";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  modeForSite,
  SETTINGS_KEY,
  type Settings,
  saveSettings,
  settingsFrom,
} from "./settings.ts";

/** How long the toast after an automatic change stays, in seconds. */
const TOAST_SECONDS = 8;

/** The settings as last read. */
let settings: Settings = DEFAULT_SETTINGS;

/** The stand-ins of this tab: one per person across pastes, gone when the tab closes. */
const vault = new StandInVault();

/** The panel, made on the first paste that needs it. */
let panel: PreviewPanel | null = null;

/** Stops watching replies, while the setting is on. */
let stopWatchingReplies: (() => void) | null = null;

/** The panel, made if it is not yet. */
function thePanel(): PreviewPanel {
  panel ??= new PreviewPanel(document);
  return panel;
}

/** Put a word on the person's private list, in storage and in the settings read here at once. */
async function addToPrivateList(term: CustomTerm): Promise<void> {
  const latest = await loadSettings();
  const customTerms = withCustomTerm(latest.customTerms, term);
  await saveSettings({ ...latest, customTerms });
  settings = { ...settings, customTerms };
}

/** Where the caret is on screen, for the panel to open beside. */
function caretRectangle(composer: Composer): DOMRect {
  const selection = document.getSelection();
  const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  const rangeRectangle = range?.getBoundingClientRect();
  if (
    rangeRectangle &&
    (rangeRectangle.width > 0 || rangeRectangle.height > 0) &&
    composer.contains(range?.startContainer ?? null)
  ) {
    return rangeRectangle;
  }
  return composer.getBoundingClientRect();
}

/** A one-line count of what changed, for the toast. */
function changedSummary(changes: readonly Change[]): string {
  const count = changes.filter((change) => change.level > 0).length;
  return `Stand-In changed ${count} ${count === 1 ? "detail" : "details"}.`;
}

/** Put text where the caret was. */
function putIn(composer: Composer, saved: SavedSelection, text: string): void {
  restoreSelection(composer, saved);
  insertIntoComposer(composer, text);
}

/** Open the panel for a held paste. */
function openPreview(
  composer: Composer,
  saved: SavedSelection,
  originalText: string,
  changes: readonly Change[],
): void {
  thePanel().open(originalText, changes, caretRectangle(composer), {
    onInsertChanged: (text) => putIn(composer, saved, text),
    onInsertOriginal: () => {
      typingCheck.keepAsWritten(changes.map((change) => change.original));
      putIn(composer, saved, originalText);
    },
    onCancel: () => restoreSelection(composer, saved),
    onAlwaysHide: async (term) => {
      await addToPrivateList(term);
      return findChanges(originalText, {
        vault,
        groupsTurnedOff: new Set(settings.groupsTurnedOff),
        customTerms: settings.customTerms,
      });
    },
  });
}

/** Put the changed text in at once, with a toast to review or undo it. */
function insertAutomatically(
  composer: Composer,
  originalText: string,
  changes: readonly Change[],
): void {
  const changedText = applyChanges(originalText, changes);
  insertIntoComposer(composer, changedText);
  thePanel().showToast(
    changedSummary(changes),
    [
      {
        label: "Review",
        run: () => {
          if (selectInsertedText(composer, changedText)) {
            openPreview(composer, saveSelection(composer), originalText, changes);
          }
        },
      },
      {
        label: "Undo",
        run: () => {
          if (selectInsertedText(composer, changedText)) {
            typingCheck.keepAsWritten(changes.map((change) => change.original));
            insertIntoComposer(composer, originalText);
          }
        },
      },
    ],
    TOAST_SECONDS,
  );
}

/**
 * The typing check: marks as the person types, and a hold on send. It follows the site's mode
 * (Off turns it off) and its own setting. Marks are found with a fresh vault, so they hand out
 * no stand-ins as words are half typed, and the tab's stand-ins are never marked.
 */
const typingCheck = startTypingCheck({
  document,
  isOn: () => settings.checkWhileTyping && modeForSite(settings, location.host) !== "off",
  changesIn: (text, purpose) => {
    const groupsTurnedOff = new Set(settings.groupsTurnedOff);
    const customTerms = settings.customTerms;
    if (purpose === "send") {
      return findChanges(text, { vault, groupsTurnedOff, customTerms });
    }
    return findChanges(text, { groupsTurnedOff, customTerms }).filter(
      (change) => !isAlreadyAStandIn(change.original, vault),
    );
  },
  panel: thePanel,
  addToPrivateList,
});

/** Hold a paste into a chat's box, if there is anything to change in it. */
function onPaste(event: ClipboardEvent): void {
  if ((event as unknown as Record<string, unknown>)[OWN_PASTE_MARK] === true) return;
  const mode = modeForSite(settings, location.host);
  if (mode === "off") return;
  const composer = composerOf(event.target);
  const transfer = event.clipboardData;
  if (!composer || !transfer || transfer.files.length > 0) return;
  const originalText = transfer.getData("text/plain");
  if (originalText.trim() === "") return;
  const changes = findChanges(originalText, {
    vault,
    groupsTurnedOff: new Set(settings.groupsTurnedOff),
    customTerms: settings.customTerms,
  });
  if (changes.length === 0 || (mode === "auto" && !anyChangeMade(changes))) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (mode === "auto") {
    insertAutomatically(composer, originalText, changes);
  } else {
    openPreview(composer, saveSelection(composer), originalText, changes);
  }
}

/** While the panel is open, Enter pastes the changed text and Esc cancels; the chat never sees them. */
function onKeyDown(event: KeyboardEvent): void {
  if (!panel?.isOpen() || panel.isEditingTerm() || event.isComposing) return;
  if (
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey
  ) {
    event.preventDefault();
    event.stopImmediatePropagation();
    panel.insertChanged();
  } else if (event.key === "Escape") {
    event.preventDefault();
    event.stopImmediatePropagation();
    panel.cancel();
  }
}

/** Tell the title guard in the page whether to keep the tab's title plain, to match the setting. */
function followTitleSetting(): void {
  const signal: TitleGuardSignal = settings.plainTabTitles ? "on" : "off";
  document.dispatchEvent(new CustomEvent(TITLE_GUARD_EVENT, { detail: signal }));
}

/** Start or stop restoring the originals in replies, to match the setting. */
function followRepliesSetting(): void {
  if (settings.showRealDetailsInReplies && !stopWatchingReplies && document.body) {
    stopWatchingReplies = watchReplies(document, vault);
  } else if (!settings.showRealDetailsInReplies && stopWatchingReplies) {
    stopWatchingReplies();
    stopWatchingReplies = null;
  }
}

document.addEventListener("paste", onPaste, true);
window.addEventListener("keydown", onKeyDown, true);

chrome.storage.local
  .get(SETTINGS_KEY)
  .then((stored) => {
    settings = settingsFrom(stored[SETTINGS_KEY]);
    followTitleSetting();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", followRepliesSetting, { once: true });
    } else {
      followRepliesSetting();
    }
  })
  .catch((error: unknown) => console.error("Stand-In could not read its settings:", error));

chrome.storage.onChanged.addListener((changes, areaName) => {
  const changed = changes[SETTINGS_KEY];
  if (areaName === "local" && changed) {
    settings = settingsFrom(changed.newValue);
    followTitleSetting();
    followRepliesSetting();
    typingCheck.refresh();
  }
});
