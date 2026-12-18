/**
 * What Stand-In does with typing, beside pastes: it marks the details in the message box as the
 * person types (`live-marks.ts`), and when a message that still holds details is sent, by Enter or
 * by the chat's send button, it holds the message and opens the panel. "Send with changes" puts
 * the changed text in and sends it; "Send as written" sends it as it is; "Keep editing" goes back
 * to the box. A detail kept as written once is not marked or held again in this tab.
 *
 * Sending again after the panel goes through the chat's own way: a click on the button that was
 * pressed, or an Enter on the box, which Stand-In lets through once.
 */

import type { CustomTerm } from "../core/custom-terms.ts";
import { anyChangeMade } from "../core/rewrite.ts";
import type { Change } from "../core/types.ts";
import {
  type Composer,
  composerOf,
  composerText,
  insertIntoComposer,
  selectWholeComposer,
} from "./composer.ts";
import { LiveMarks } from "./live-marks.ts";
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
  /** Never mark or hold these details again in this tab: the person chose them as written. */
  keepAsWritten(originals: readonly string[]): void;
  /** Draw the marks again, after a setting changed. */
  refresh(): void;
}

/** How long typing must pause before the marks are found again, in milliseconds. */
const MARKS_PAUSE_MILLISECONDS = 200;

/** The longest text marked as it is typed, in characters; a longer one is checked on send. */
const LONGEST_MARKED_TEXT = 20_000;

/** How long the one send Stand-In lets through stays allowed, in milliseconds. */
const SEND_ALLOWANCE_MILLISECONDS = 1_000;

/** How the person sent the message: Enter in the box, or a button. */
type SendTrigger = { readonly kind: "enter" } | { readonly kind: "button"; button: HTMLElement };

/** Words on a button, in its label, title or test id, that say it sends the message. */
const SEND_BUTTON_WORDS = /\bsend\b|\bsubmit\b/i;

/** Whether an element is the chat's send button for a composer. */
function isSendButton(element: HTMLElement, composer: Composer | null): boolean {
  if (element.closest("[data-stand-in]")) return false;
  const describing = [
    element.getAttribute("aria-label"),
    element.getAttribute("title"),
    element.getAttribute("data-testid"),
    element.id,
  ].join(" ");
  if (SEND_BUTTON_WORDS.test(describing)) return true;
  const isSubmit = element.getAttribute("type") === "submit";
  const form = element.closest("form");
  return isSubmit && form !== null && composer !== null && form.contains(composer);
}

/** Start checking typing on a chat page. */
export function startTypingCheck(needs: TypingCheckNeeds): TypingCheck {
  const { document } = needs;
  const keptAsWritten = new Set<string>();
  let composer: Composer | null = null;
  let marks: LiveMarks | null = null;
  let pauseTimer: number | undefined;
  let frameRequested = false;
  let sendAllowedUntil = 0;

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
      marks?.clear();
      return;
    }
    const liveMarks = theMarks();
    const text = liveMarks.textOf(current);
    if (text.trim() === "" || text.length > LONGEST_MARKED_TEXT) {
      liveMarks.clear();
      return;
    }
    liveMarks.show(current, { text, changes: changesToMake(text, "marks") });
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
  const replaceText = (target: Composer, text: string): void => {
    selectWholeComposer(target);
    insertIntoComposer(target, text);
  };

  /** Keep the details the person turned off in the panel, so they are not held again. */
  const keepTurnedOff = (changes: readonly Change[]): void => {
    for (const change of changes) {
      if (change.level === 0) keptAsWritten.add(change.original.trim());
    }
  };

  /** Send again the chat's own way, letting it through once. */
  const sendAgain = (target: Composer, trigger: SendTrigger): void => {
    sendAllowedUntil = Date.now() + SEND_ALLOWANCE_MILLISECONDS;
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
    marks?.clear();
    needs.panel().open(text, changes, anchorOf(target), {
      words: REVIEW_WORDS,
      onInsertChanged: (changedText, finalChanges) => {
        keepTurnedOff(finalChanges);
        replaceText(target, changedText);
        drawMarksAfterPause();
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
    marks?.clear();
    needs.panel().open(text, changes, anchorOf(target), {
      words: SEND_WORDS,
      onInsertChanged: (changedText, finalChanges) => {
        keepTurnedOff(finalChanges);
        replaceText(target, changedText);
        (document.defaultView ?? window).setTimeout(() => sendAgain(target, trigger), 60);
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

  /** Whether a send is the one Stand-In lets through, using it up. */
  const isAllowedSend = (): boolean => {
    if (Date.now() > sendAllowedUntil) return false;
    sendAllowedUntil = 0;
    return true;
  };

  /** Keep details as written from now on in this tab. */
  const keepAsWritten = (originals: readonly string[]): void => {
    for (const original of originals) keptAsWritten.add(original.trim());
  };

  document.addEventListener(
    "input",
    (event) => {
      const target = composerOf(event.target);
      if (!target) return;
      composer = target;
      drawMarksAfterPause();
    },
    true,
  );
  document.addEventListener(
    "focusin",
    (event) => {
      const target = composerOf(event.target);
      if (!target) return;
      composer = target;
      drawMarksSoon();
    },
    true,
  );
  const view = document.defaultView ?? window;
  view.addEventListener("scroll", drawMarksSoon, { capture: true, passive: true });
  view.addEventListener("resize", drawMarksSoon, { passive: true });

  view.addEventListener(
    "keydown",
    (event) => {
      if (
        event.key !== "Enter" ||
        event.shiftKey ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.isComposing
      ) {
        return;
      }
      const target = composerOf(event.target);
      if (!target || needs.panel().isOpen()) return;
      if (isAllowedSend() || !needs.isOn()) return;
      composer = target;
      if (holdIfNeeded(target, { kind: "enter" })) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
  document.addEventListener(
    "click",
    (event) => {
      const element = event.target instanceof Element ? event.target : null;
      const button = element?.closest<HTMLElement>('button, [role="button"], input[type="submit"]');
      const target = composer?.isConnected ? composer : null;
      if (!button || !target || !isSendButton(button, target)) return;
      if (isAllowedSend() || !needs.isOn() || needs.panel().isOpen()) return;
      if (holdIfNeeded(target, { kind: "button", button })) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );

  return {
    keepAsWritten,
    refresh: drawMarksSoon,
  };
}
