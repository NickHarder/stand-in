/**
 * What Stand-In does with typing, beside pastes: it marks the details in the message box as the
 * person types (`live-marks.ts`), and when a message that still holds details is sent, by Enter or
 * by the chat's send button, it holds the message and opens the panel. "Send with changes" puts
 * the changed text in and sends it; "Send as written" sends it as it is; "Keep editing" goes back
 * to the box. A detail kept as written once is not marked or held again in this tab.
 *
 * Sending again after the panel goes through the chat's own way: a click on the button that was
 * pressed, or an Enter on the box. Only what the person does is checked: Stand-In passes over
 * events a script made, its own among them, so the page cannot use the check to try out words and
 * learn what is on the private list. If the box did not take the changes, nothing is sent.
 */

import type { CustomTerm } from "../core/custom-terms.ts";
import { anyChangeMade } from "../core/rewrite.ts";
import type { Change } from "../core/types.ts";
import {
  type Composer,
  composerOfEvent,
  composerText,
  insertAtNewSelection,
  selectWholeComposer,
} from "./composer.ts";
import { LiveMarks, type MarkedText } from "./live-marks.ts";
import { type PreviewPanel, REVIEW_WORDS, SEND_WORDS } from "./preview-panel.ts";

/** What the typing check needs from the content script. */
export interface TypingCheckNeeds {
  readonly document: Document;
  /** Whether typing is checked on this site now (the setting, and the site's mode not Off). */
  readonly isOn: () => boolean;
  /** The changes for a text, with the tab's stand-ins; for marks, without handing out new ones. */
  readonly changesIn: (text: string, purpose: "marks" | "send") => Change[];
  /** The panel, made if it is not yet. */
  readonly panel: () => PreviewPanel;
  /** Put a word on the person's private list. */
  readonly addToPrivateList: (term: CustomTerm) => Promise<void>;
}

/** What the content script can ask of the typing check. */
export interface TypingCheck {
  /** Begin listening. */
  start(): void;
  /** Never mark or hold these details again in this tab: the person chose them as written. */
  keepAsWritten(originals: readonly string[]): void;
  /** Draw the marks again, after a setting changed. */
  refresh(): void;
}

/** How long typing must pause before the marks are found again, in milliseconds. */
const MARKS_PAUSE_MILLISECONDS = 200;

/** The longest text marked as it is typed, in characters; a longer one is checked on send. */
const LONGEST_MARKED_TEXT = 20_000;

/** How long the editor gets to take the changed text before the message is sent, in milliseconds. */
const EDITOR_SETTLES_MILLISECONDS = 60;

/** The shortest detail looked for in the box after a change, to see that the change was made. */
const SHORTEST_CHECKED_DETAIL = 3;

/** How long that message stays, in seconds. */
const NOT_SENT_SECONDS = 12;

/** What the person reads when the chat's box did not take the changes. */
const NOT_SENT_MESSAGE =
  "The chat did not take the changes, so nothing was sent. Edit it by hand, then send it.";

/** How the person sent the message: Enter in the box, with Ctrl or Cmd or without, or a button. */
type SendTrigger =
  | { readonly kind: "enter"; readonly ctrlKey: boolean; readonly metaKey: boolean }
  | { readonly kind: "button"; readonly button: HTMLElement };

/**
 * Words on a button, in its label, title, test id or class, that say it sends the message, in the
 * languages the chat sites are most used in.
 */
const SEND_BUTTON_WORDS =
  /(?<!\p{L})(?:send|submit|senden|absenden|envoyer|soumettre|enviar|mandar|invia|verzenden|versturen|wyślij|skicka|gönder|kirim|отправить|надіслати|送信|送出|发送|傳送|提交|보내기|전송|إرسال|भेजें)(?!\p{L})/iu;

/** Whether an element is the chat's send button for a composer. */
function isSendButton(element: HTMLElement, composer: Composer | null): boolean {
  if (element.closest("[data-stand-in]")) return false;
  const describing = [
    element.getAttribute("aria-label"),
    element.getAttribute("title"),
    element.getAttribute("data-testid"),
    element.id,
    element.getAttribute("class"),
  ].join(" ");
  if (SEND_BUTTON_WORDS.test(describing)) return true;
  const isSubmit = element.getAttribute("type") === "submit";
  const form = element.closest("form");
  if (isSubmit && form !== null && composer !== null && form.contains(composer)) return true;
  return composer !== null && isTheLastUnnamedButton(element, composer);
}

/** Whether a button says in no way what it does: no label, title, test id or words. */
function isUnnamed(button: HTMLElement): boolean {
  const names = ["aria-label", "aria-labelledby", "title", "data-testid"];
  return !names.some((name) => button.getAttribute(name)) && button.innerText.trim() === "";
}

/**
 * Whether a button is the send button by where it stands: only an icon, the last button around the
 * box, and none of those buttons says that it sends. A chat that drops its labels in a new layout
 * would otherwise let a message past; a wrong guess costs a look at the panel.
 */
function isTheLastUnnamedButton(element: HTMLElement, composer: Composer): boolean {
  if (!isUnnamed(element)) return false;
  let around = composer.parentElement;
  while (around && !around.contains(element)) around = around.parentElement;
  if (!around || around === composer.ownerDocument.body) return false;
  const buttons = [...around.querySelectorAll<HTMLElement>('button, [role="button"]')];
  const saysItSends = (button: HTMLElement): boolean =>
    SEND_BUTTON_WORDS.test(
      `${button.getAttribute("aria-label") ?? ""} ${button.getAttribute("title") ?? ""} ${button.getAttribute("data-testid") ?? ""}`,
    );
  return buttons.at(-1) === element && !buttons.some(saysItSends);
}

/** Start checking typing on a chat page. */
export function startTypingCheck(needs: TypingCheckNeeds): TypingCheck {
  const { document } = needs;
  const keptAsWritten = new Set<string>();
  let composer: Composer | null = null;
  let marks: LiveMarks | null = null;
  let pauseTimer: number | undefined;
  let frameRequested = false;
  /** The changes last found for the marks, so a scroll only moves them. */
  let lastMarked: MarkedText | null = null;
  let markedComposer: Composer | null = null;
  /** Follows the marked box as it grows, moves away or leaves the page. */
  const boxObserver = new ResizeObserver(() => drawMarksSoon());

  /** The changes still to make in a text: those not kept as written. */
  const changesToMake = (text: string, purpose: "marks" | "send"): Change[] =>
    needs.changesIn(text, purpose).filter((change) => !keptAsWritten.has(change.original.trim()));

  /** The marks, made over the panel's layer if they are not yet. */
  const theMarks = (): LiveMarks => {
    marks ??= new LiveMarks(document, needs.panel().layer, () => {
      if (composer) openReview(composer);
    });
    return marks;
  };

  /** Find and draw the marks over the box now. */
  const drawMarks = (): void => {
    const current = composer;
    if (!current?.isConnected || !needs.isOn() || needs.panel().isOpen()) {
      clearMarks();
      return;
    }
    const liveMarks = theMarks();
    const text = liveMarks.textOf(current);
    if (text.trim() === "" || text.length > LONGEST_MARKED_TEXT) {
      clearMarks();
      return;
    }
    if (lastMarked?.text !== text) {
      lastMarked = { text, changes: changesToMake(text, "marks") };
    }
    if (!anyChangeMade(lastMarked.changes)) {
      clearMarks();
      return;
    }
    liveMarks.show(current, lastMarked);
    if (markedComposer !== current) {
      boxObserver.disconnect();
      boxObserver.observe(current);
      markedComposer = current;
    }
  };

  /** Take the marks away and stop following the box. */
  const clearMarks = (): void => {
    marks?.clear();
    boxObserver.disconnect();
    markedComposer = null;
  };

  /** Draw the marks on the next frame, once however often it is asked. */
  const drawMarksSoon = (): void => {
    if (frameRequested) return;
    frameRequested = true;
    (document.defaultView ?? window).requestAnimationFrame(() => {
      frameRequested = false;
      drawMarks();
    });
  };

  /** Draw the marks once typing pauses. */
  const drawMarksAfterPause = (): void => {
    const view = document.defaultView ?? window;
    view.clearTimeout(pauseTimer);
    pauseTimer = view.setTimeout(drawMarksSoon, MARKS_PAUSE_MILLISECONDS);
  };

  /** Put a whole new text in the box, through the editor's own pipeline. */
  const replaceText = async (target: Composer, text: string): Promise<void> => {
    selectWholeComposer(target);
    await insertAtNewSelection(target, text);
  };

  /** Keep the details the person turned off in the panel, so they are not held again. */
  const keepTurnedOff = (changes: readonly Change[]): void => {
    for (const change of changes) {
      if (change.level === 0) keptAsWritten.add(change.original.trim());
    }
    lastMarked = null;
  };

  /** Whether a detail that was to be changed still stands in the box. */
  const stillHolds = (
    target: Composer,
    changedText: string,
    finalChanges: readonly Change[],
  ): boolean => {
    const shown = composerText(target);
    return finalChanges.some((change) => {
      const original = change.original.trim();
      return (
        change.level > 0 &&
        original.length >= SHORTEST_CHECKED_DETAIL &&
        !changedText.includes(original) &&
        shown.includes(original)
      );
    });
  };

  /** Send again the chat's own way; the listeners below pass over what a script does. */
  const sendAgain = (target: Composer, trigger: SendTrigger): void => {
    if (trigger.kind === "button" && trigger.button.isConnected) {
      trigger.button.click();
      return;
    }
    target.focus({ preventScroll: true });
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        ctrlKey: trigger.kind === "enter" && trigger.ctrlKey,
        metaKey: trigger.kind === "enter" && trigger.metaKey,
        bubbles: true,
        cancelable: true,
      }),
    );
  };

  /** Where the panel opens: at the box's top left corner. */
  const anchorOf = (target: Composer): DOMRect => {
    const box = target.getBoundingClientRect();
    return new DOMRect(box.left, box.top, 0, 0);
  };

  /** Open the panel from the badge: make the changes or keep the text as written. */
  const openReview = (target: Composer): void => {
    const text = composerText(target);
    const changes = changesToMake(text, "send");
    if (!anyChangeMade(changes)) return;
    clearMarks();
    needs.panel().open(text, changes, anchorOf(target), {
      words: REVIEW_WORDS,
      onInsertChanged: (changedText, finalChanges) => {
        keepTurnedOff(finalChanges);
        void replaceText(target, changedText).then(drawMarksAfterPause);
      },
      onInsertOriginal: () => {
        keepAsWritten(changes.map((change) => change.original));
        target.focus({ preventScroll: true });
        drawMarksSoon();
      },
      onCancel: () => {
        target.focus({ preventScroll: true });
        drawMarksSoon();
      },
      onAlwaysHide: async (term) => {
        await needs.addToPrivateList(term);
        return changesToMake(text, "send");
      },
    });
  };

  /** Hold a message on its way out if it still holds details. Returns whether it was held. */
  const holdIfNeeded = (target: Composer, trigger: SendTrigger): boolean => {
    const text = composerText(target);
    if (text.trim() === "") return false;
    const changes = changesToMake(text, "send");
    if (!anyChangeMade(changes)) return false;
    clearMarks();
    needs.panel().open(text, changes, anchorOf(target), {
      words: SEND_WORDS,
      onInsertChanged: async (changedText, finalChanges) => {
        keepTurnedOff(finalChanges);
        await replaceText(target, changedText);
        (document.defaultView ?? window).setTimeout(() => {
          if (stillHolds(target, changedText, finalChanges)) {
            needs.panel().showToast(NOT_SENT_MESSAGE, [], NOT_SENT_SECONDS);
            drawMarksSoon();
            return;
          }
          sendAgain(target, trigger);
        }, EDITOR_SETTLES_MILLISECONDS);
      },
      onInsertOriginal: () => {
        keepAsWritten(changes.map((change) => change.original));
        sendAgain(target, trigger);
      },
      onCancel: () => {
        target.focus({ preventScroll: true });
        drawMarksSoon();
      },
      onAlwaysHide: async (term) => {
        await needs.addToPrivateList(term);
        return changesToMake(text, "send");
      },
    });
    return true;
  };

  /** Keep details as written from now on in this tab. */
  const keepAsWritten = (originals: readonly string[]): void => {
    for (const original of originals) keptAsWritten.add(original.trim());
    lastMarked = null;
  };

  const view = document.defaultView ?? window;

  /** Follow the box being written in: its marks come once typing pauses. */
  const onInput = (event: Event): void => {
    const target = event.isTrusted ? composerOfEvent(event) : null;
    if (!target) return;
    composer = target;
    drawMarksAfterPause();
  };

  /** Follow the box the person goes to. */
  const onFocus = (event: FocusEvent): void => {
    const target = composerOfEvent(event);
    if (!target) return;
    composer = target;
    drawMarksSoon();
  };

  /** Hold a message sent by Enter, alone or with Ctrl or Cmd. */
  const onEnter = (event: KeyboardEvent): void => {
    const isASend = event.key === "Enter" && !event.shiftKey && !event.altKey;
    if (!isASend || !event.isTrusted || event.isComposing) return;
    const target = composerOfEvent(event);
    if (!target || !needs.isOn() || needs.panel().isOpen()) return;
    composer = target;
    const { ctrlKey, metaKey } = event;
    if (holdIfNeeded(target, { kind: "enter", ctrlKey, metaKey })) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };

  /** Hold a message sent by the chat's button. */
  const onClick = (event: MouseEvent): void => {
    if (!event.isTrusted) return;
    const element = event.composedPath()[0];
    const button = (element instanceof Element ? element : null)?.closest<HTMLElement>(
      'button, [role="button"], input[type="submit"]',
    );
    const target = composer?.isConnected ? composer : null;
    if (!button || !target || !isSendButton(button, target)) return;
    if (!needs.isOn() || needs.panel().isOpen()) return;
    if (holdIfNeeded(target, { kind: "button", button })) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };

  return {
    start: () => {
      view.addEventListener("input", onInput, true);
      view.addEventListener("focusin", onFocus, true);
      view.addEventListener("keydown", onEnter, true);
      view.addEventListener("click", onClick, true);
      view.addEventListener("scroll", drawMarksSoon, { capture: true, passive: true });
      view.addEventListener("resize", drawMarksSoon, { passive: true });
    },
    keepAsWritten,
    refresh: () => {
      lastMarked = null;
      drawMarksSoon();
    },
  };
}
