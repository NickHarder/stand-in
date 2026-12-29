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
 * Listeners sit on the window, first in line, so a held paste is not seen by the page's own.
 * Nothing is sent anywhere: the rewriting is rules and lists bundled in this script.
 */

import { CHAT_CHECK_QUESTION, type ChatCheckAnswer } from "./core/chat-check.ts";
import { type CustomTerm, withCustomTerm } from "./core/custom-terms.ts";
import { anyChangeMade, applyChanges, findChanges, isAlreadyAStandIn } from "./core/rewrite.ts";
import { StandInVault } from "./core/stand-ins.ts";
import {
  TITLE_GUARD_GREETING,
  TITLE_GUARD_READY,
  type TitleGuardSignal,
} from "./core/title-guard-signal.ts";
import type { Change } from "./core/types.ts";
import {
  type Composer,
  composerNow,
  composerOfEvent,
  composerText,
  hasComposer,
  insertAtNewSelection,
  insertIntoComposer,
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

/** Native `EventTarget.prototype.addEventListener`, cached at startup. */
const addListener = EventTarget.prototype.addEventListener;

/** Native `EventTarget.prototype.removeEventListener`, cached at startup. */
const removeListener = EventTarget.prototype.removeEventListener;

/** Native `EventTarget.prototype.dispatchEvent`, cached at startup. */
const dispatch = EventTarget.prototype.dispatchEvent;

/** Native `CustomEvent` constructor, cached at startup. */
const CustomEventKind = CustomEvent;

/** The name this page's title guard listens to, unknown to the page's own scripts. */
const TITLE_GUARD_CHANNEL = crypto.randomUUID();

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

/** How long the chat's editor gets to show a paste before Stand-In looks for it, in milliseconds. */
const PASTE_SHOWS_MILLISECONDS = 250;

/** How long the message that a paste was not taken stays, in seconds. */
const NOT_PASTED_SECONDS = 12;

/** What the person reads when the chat's box did not take a paste. */
const NOT_PASTED_MESSAGE =
  "The chat did not take the paste. Your clipboard still has the original, so you can try again.";

/**
 * The length from which a paste that is not in the box may be beside it: chats make an attached
 * file of a long one, so its absence says nothing.
 */
const MAY_BECOME_A_FILE_CHARACTERS = 1500;

/** Say so if a paste put in has not changed the box. */
function checkItWentIn(composer: Composer | null, textBefore: string, pasted: string): void {
  if (composer && pasted.length >= MAY_BECOME_A_FILE_CHARACTERS) return;
  if (composer?.isConnected && composerText(composer) !== textBefore) return;
  thePanel().showToast(NOT_PASTED_MESSAGE, [], NOT_PASTED_SECONDS);
}

/** Put text where the caret was. */
async function putIn(
  meant: Composer,
  saved: SavedSelection,
  text: string,
  html = "",
): Promise<void> {
  const composer = composerNow(meant);
  const textBefore = composer ? composerText(composer) : "";
  if (composer) {
    restoreSelection(composer, saved);
    await insertAtNewSelection(composer, text, html);
  }
  setTimeout(() => checkItWentIn(composer, textBefore, text), PASTE_SHOWS_MILLISECONDS);
}

/** What was pasted: its text, and its HTML so that the original can go in as it was copied. */
interface HeldPaste {
  readonly text: string;
  readonly html: string;
}

/** Open the panel for a held paste. */
function openPreview(
  composer: Composer,
  saved: SavedSelection,
  paste: HeldPaste,
  changes: readonly Change[],
): void {
  thePanel().open(paste.text, changes, caretRectangle(composer), {
    onInsertChanged: (text, finalChanges) => {
      typingCheck.keepAsWritten(
        finalChanges.filter((change) => change.level === 0).map((change) => change.original),
      );
      void putIn(composer, saved, text);
    },
    onInsertOriginal: () => {
      typingCheck.keepAsWritten(changes.map((change) => change.original));
      void putIn(composer, saved, paste.text, paste.html);
    },
    onCancel: () => restoreSelection(composer, saved),
    onAlwaysHide: async (term) => {
      await addToPrivateList(term);
      return findChanges(paste.text, {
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
  paste: HeldPaste,
  changes: readonly Change[],
): void {
  const changedText = applyChanges(paste.text, changes);
  const textBefore = composerText(composer);
  insertIntoComposer(composer, changedText);
  thePanel().showToast(
    changedSummary(changes),
    [
      {
        label: "Review",
        run: () => {
          if (selectInsertedText(composer, changedText)) {
            openPreview(composer, saveSelection(composer), paste, changes);
          }
        },
      },
      {
        label: "Undo",
        run: () => {
          if (selectInsertedText(composer, changedText)) {
            typingCheck.keepAsWritten(changes.map((change) => change.original));
            void insertAtNewSelection(composer, paste.text, paste.html);
          }
        },
      },
    ],
    TOAST_SECONDS,
  );
  setTimeout(() => {
    if (composer.isConnected) checkItWentIn(composer, textBefore, changedText);
  }, PASTE_SHOWS_MILLISECONDS);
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

/**
 * Hold a paste into a chat's box, if there is anything to change in it. Only a paste the person
 * made: a script on the page that sends its own would learn, from what changes, which words are on
 * the private list. A paste from a spreadsheet brings a picture of its cells beside their text; it
 * is the text that counts.
 */
function onPaste(event: ClipboardEvent): void {
  if (!event.isTrusted) return;
  const mode = modeForSite(settings, location.host);
  if (mode === "off") return;
  const composer = composerOfEvent(event);
  const transfer = event.clipboardData;
  if (!composer || !transfer) return;
  const originalText = transfer.getData("text/plain");
  if (originalText.trim() === "") return;
  const changes = findChanges(originalText, {
    vault,
    groupsTurnedOff: new Set(settings.groupsTurnedOff),
    customTerms: settings.customTerms,
  });
  if (!anyChangeMade(changes)) return;
  const paste: HeldPaste = { text: originalText, html: transfer.getData("text/html") };
  event.preventDefault();
  event.stopImmediatePropagation();
  if (mode === "auto") {
    insertAutomatically(composer, paste, changes);
  } else {
    openPreview(composer, saveSelection(composer), paste, changes);
  }
}

/**
 * Keep what the person does inside the panel from the page. The panel's root is closed, but key
 * and text events still cross it, letters and all, so a script on the page could read a word as it
 * is typed for the private list. They are stopped here, before any listener of the page's, and the
 * panel is told of the keys it needs.
 */
function shieldPanel(event: Event): void {
  if (!panel?.isInside(event)) return;
  event.stopImmediatePropagation();
  if (event.type === "keydown") panel.handleKey(event as KeyboardEvent);
}

/** The panel's keys while the focus is still on the page: the chat never sees them. */
function onKeyDown(event: KeyboardEvent): void {
  if (!event.isTrusted || event.isComposing || !panel?.isOpen()) return;
  const isPlainEnter =
    event.key === "Enter" && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey;
  if (!isPlainEnter && event.key !== "Escape" && event.key !== "Tab") return;
  event.preventDefault();
  event.stopImmediatePropagation();
  panel.handleKey(event);
}

/** Tell the title guard in the page whether to keep the tab's title plain, to match the setting. */
function followTitleSetting(): void {
  const signal: TitleGuardSignal = settings.plainTabTitles ? "on" : "off";
  dispatch.call(document, new CustomEventKind(TITLE_GUARD_CHANNEL, { detail: signal }));
}

/** Send the agreed title-guard channel name and report whether the guard claimed it. */
function greetTitleGuard(): boolean {
  return !dispatch.call(
    document,
    new CustomEventKind(TITLE_GUARD_GREETING, {
      detail: TITLE_GUARD_CHANNEL,
      cancelable: true,
    }),
  );
}

/** Re-send the greeting when the title guard announces it is ready, before page scripts run. */
function onTitleGuardReady(): void {
  if (document.scripts.length !== 0) {
    removeListener.call(document, TITLE_GUARD_READY, onTitleGuardReady, true);
    return;
  }
  if (greetTitleGuard()) {
    removeListener.call(document, TITLE_GUARD_READY, onTitleGuardReady, true);
    followTitleSetting();
  }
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

/** The events that carry keys or text out of a closed shadow root. */
const TEXT_EVENTS = [
  "keydown",
  "keypress",
  "keyup",
  "beforeinput",
  "input",
  "compositionstart",
  "compositionupdate",
  "compositionend",
  "copy",
  "cut",
  "paste",
] as const;

for (const eventName of TEXT_EVENTS) window.addEventListener(eventName, shieldPanel, true);
window.addEventListener("keydown", onKeyDown, true);
window.addEventListener("paste", onPaste, true);
typingCheck.start();
if (!greetTitleGuard()) {
  addListener.call(document, TITLE_GUARD_READY, onTitleGuardReady, true);
}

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

chrome.runtime.onMessage.addListener((question: unknown, sender, answer) => {
  if (sender.id !== chrome.runtime.id) return;
  if (question !== CHAT_CHECK_QUESTION) return;
  answer({ hasMessageBox: hasComposer(document) } satisfies ChatCheckAnswer);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  const changed = changes[SETTINGS_KEY];
  if (areaName === "local" && changed) {
    settings = settingsFrom(changed.newValue);
    followTitleSetting();
    followRepliesSetting();
    typingCheck.refresh();
  }
});
