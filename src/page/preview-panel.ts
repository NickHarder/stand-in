/**
 * The preview panel a held paste opens, and the toast an automatic change shows.
 *
 * The panel shows the paste as it will go in, each change marked: plum underline for a swap (a
 * stand-in, put back in replies if the person asks), lilac for a generalisation (wider, and kept).
 * A click on a mark, or its box in the list, turns a change off and on; the arrows move a
 * generalisation a rung up or down its ladder. Enter puts the changed text in, Esc cancels, and
 * "Paste original" is always one click away. The original never touches the chat page until the
 * person chooses it.
 */

import {
  CUSTOM_TERM_KIND_LABELS,
  CUSTOM_TERM_KINDS,
  type CustomTerm,
  type CustomTermKind,
  LONGEST_CUSTOM_TERM,
} from "../core/custom-terms.ts";
import { applyChanges } from "../core/rewrite.ts";
import type { Change, DetailCategory } from "../core/types.ts";
import { makeElement, makeIcon } from "./dom.ts";
import { PANEL_STYLESHEET } from "./panel-style.ts";

/** What each kind of detail is called in the list. */
const CATEGORY_LABELS: Readonly<Record<DetailCategory, string>> = {
  custom: "your list",
  name: "name",
  email: "email",
  phone: "phone",
  "card-number": "card",
  "government-id": "ID number",
  "bank-account": "bank account",
  "ip-address": "IP address",
  "health-id": "health ID",
  "crypto-wallet": "wallet",
  "device-id": "device address",
  "profile-link": "account",
  "secret-key": "key",
  "street-address": "street",
  postcode: "postcode",
  place: "place",
  school: "school",
  employer: "employer",
  age: "age",
  date: "date",
  year: "year",
};

/** The one line that says the detection is rules, not a model, and can miss things. */
export const MAY_MISS_LINE =
  "Basic detection: some details may be missed. Read it before you send.";

/** The words on the panel's buttons, and what it calls the text it holds. */
export interface PanelWords {
  /** The dialog's name for screen readers. */
  readonly title: string;
  readonly primary: string;
  readonly original: string;
  readonly cancel: string;
}

/** The panel's words for a held paste. */
export const PASTE_WORDS: PanelWords = {
  title: "Stand-In: check your paste",
  primary: "Paste with changes",
  original: "Paste original",
  cancel: "Cancel",
};

/** The panel's words for a typed message held as it was sent. */
export const SEND_WORDS: PanelWords = {
  title: "Stand-In: check your message",
  primary: "Send with changes",
  original: "Send as written",
  cancel: "Edit",
};

/** The panel's words for a typed message opened from the badge. */
export const REVIEW_WORDS: PanelWords = {
  title: "Stand-In: check your message",
  primary: "Make the changes",
  original: "Keep as written",
  cancel: "Close",
};

/** The most changes listed under the text; a contact list of thousands would freeze the page. */
const MOST_ROWS = 100;

/** The parts of the panel that scroll on their own. */
const SCROLLING_PARTS = [".body", ".preview"] as const;

/** What the panel reports back. */
export interface PanelChoices {
  /** The words on its buttons; a paste's when absent. */
  readonly words?: PanelWords;
  /** Put the changed text in. */
  readonly onInsertChanged: (text: string, changes: readonly Change[]) => void | Promise<void>;
  /** Put the original in. */
  readonly onInsertOriginal: () => void;
  /** Close with nothing put in. */
  readonly onCancel: () => void;
  /**
   * Put a word on the person's private list, and give back the changes for the same text with it
   * on the list. Absent, the panel offers no "Always hide".
   */
  readonly onAlwaysHide?: (term: CustomTerm) => Promise<readonly Change[]>;
}

/** The text a change shows at its rung, "(removed)" for an empty one. */
function shownReplacement(change: Change, level: number): string {
  const replacement = change.ladder[level] ?? change.original;
  return replacement.trim() === "" ? "(removed)" : replacement.trim();
}

/** The shadow root Stand-In draws in, made once per page. */
function shadowRootFor(document: Document): {
  host: HTMLElement;
  root: ShadowRoot;
  container: HTMLElement;
} {
  const host = document.createElement("stand-in-panel");
  host.setAttribute("data-stand-in", "");
  const root = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = PANEL_STYLESHEET;
  const container = makeElement(document, "div", { className: "stand-in" });
  root.append(style, container);
  // A press inside is not the page's: a menu that closes on a press outside it stays as it is.
  for (const eventName of ["click", "mousedown", "mouseup", "pointerdown", "pointerup"]) {
    container.addEventListener(eventName, (event) => event.stopPropagation());
  }
  document.documentElement.append(host);
  return { host, root, container };
}

/** The preview panel and the toast, drawn in one closed shadow root. */
export class PreviewPanel {
  private readonly document: Document;
  private readonly container: HTMLElement;
  private readonly root: ShadowRoot;
  private readonly host: HTMLElement;
  private changes: Change[] = [];
  /** The word being added to the private list, while its little form is open. */
  private termDraft: string | null = null;
  private originalText = "";
  private choices: PanelChoices | null = null;
  private toastTimer: number | undefined;

  constructor(document: Document) {
    this.document = document;
    const { host, root, container } = shadowRootFor(document);
    this.host = host;
    this.root = root;
    this.container = container;
  }

  /** The element in Stand-In's shadow root that other drawings (the live marks) go in. */
  get layer(): HTMLElement {
    return this.container;
  }

  /** Whether an event came from inside Stand-In's shadow root. */
  isInside(event: Event): boolean {
    return event.target === this.host;
  }

  /**
   * Take a key while the panel is open: Esc closes the word form or the panel, Tab stays inside,
   * and Enter presses the button that has the focus, adds the word being typed, or, from anywhere
   * else, makes the changes. An Enter still held down from sending the message does nothing.
   */
  handleKey(event: KeyboardEvent): void {
    if (!this.isOpen() || event.isComposing) return;
    const focused = this.root.activeElement;
    if (event.key === "Escape") {
      event.preventDefault();
      if (this.termDraft !== null) this.cancelTerm();
      else this.cancel();
    } else if (event.key === "Tab") {
      event.preventDefault();
      this.moveFocus(event.shiftKey ? -1 : 1);
    } else if (event.key === "Enter" && event.repeat) {
      event.preventDefault();
    } else if (event.key === "Enter" && !(focused instanceof HTMLButtonElement)) {
      event.preventDefault();
      if (focused?.closest(".term-form")) this.addDraftedTerm();
      else this.insertChanged();
    }
  }

  /** Move the focus to the next or the last control of the panel, around its ends. */
  private moveFocus(direction: 1 | -1): void {
    const controls = [
      ...this.container.querySelectorAll<HTMLElement>(
        ".panel button:not(:disabled), .panel input, .panel select",
      ),
    ];
    const current = controls.indexOf(this.root.activeElement as HTMLElement);
    const next = current === -1 && direction === -1 ? -1 : current + direction;
    controls.at(next % controls.length)?.focus();
  }

  /** The text selected in the panel, or on the page, to offer as a word for the list. */
  private selectedText(): string {
    const rootSelection = (
      this.root as ShadowRoot & { getSelection?: () => Selection | null }
    ).getSelection?.();
    const selected = rootSelection?.toString() || this.document.getSelection()?.toString() || "";
    const trimmed = selected.trim();
    return trimmed.length <= LONGEST_CUSTOM_TERM && !trimmed.includes("\n") ? trimmed : "";
  }

  /** Open the little form for a word to always hide, with the selected text in it. */
  private startTerm(): void {
    this.termDraft = this.selectedText();
    this.redraw();
    this.container.querySelector<HTMLInputElement>(".term-text")?.focus();
  }

  /** Put the word in the little form on the list. */
  private addDraftedTerm(): void {
    const text = this.container.querySelector<HTMLInputElement>(".term-text")?.value ?? "";
    const kind = this.container.querySelector<HTMLSelectElement>(".term-kind")?.value;
    this.addTerm(text, kind as CustomTermKind).catch((error: unknown) =>
      console.error("Stand-In could not add the word to the private list:", error),
    );
  }

  /** Put the drafted word on the list and show the changes with it. */
  private async addTerm(text: string, kind: CustomTermKind): Promise<void> {
    const onAlwaysHide = this.choices?.onAlwaysHide;
    if (!onAlwaysHide || text.trim() === "") return;
    const before = this.changes;
    const after = await onAlwaysHide({ text: text.trim(), kind, replacement: "" });
    this.changes = after.map((change) => {
      const same = before.find(
        (old) =>
          old.startIndex === change.startIndex &&
          old.endIndex === change.endIndex &&
          old.category === change.category,
      );
      return same ? { ...change, level: same.level, onLevel: same.onLevel } : change;
    });
    this.termDraft = null;
    this.redraw();
  }

  /** Close the little form without adding. */
  private cancelTerm(): void {
    this.termDraft = null;
    this.redraw();
  }

  /** The "Always hide" link, or its little form while a word is being added. */
  private alwaysHideBlock(): HTMLElement | null {
    const document = this.document;
    if (!this.choices?.onAlwaysHide) return null;
    if (this.termDraft === null) {
      return makeElement(document, "button", {
        className: "link always",
        text: "Always hide a word…",
        attributes: {
          type: "button",
          title: "Select a word in the preview first, or type it. It goes on your private list.",
        },
        onClick: () => this.startTerm(),
      });
    }
    const input = makeElement(document, "input", {
      className: "term-text",
      attributes: {
        type: "text",
        maxlength: String(LONGEST_CUSTOM_TERM),
        placeholder: "A word or phrase",
        "aria-label": "Word or phrase to always hide",
      },
    });
    input.value = this.termDraft;
    const select = makeElement(document, "select", {
      className: "term-kind",
      attributes: { "aria-label": "What it is" },
    });
    for (const kind of CUSTOM_TERM_KINDS) {
      const option = makeElement(document, "option", {
        text: CUSTOM_TERM_KIND_LABELS[kind],
        attributes: { value: kind },
      });
      select.append(option);
    }
    return makeElement(document, "div", { className: "term-form" }, [
      input,
      select,
      makeElement(document, "button", {
        className: "primary small",
        text: "Always hide",
        attributes: { type: "button" },
        onClick: () => this.addDraftedTerm(),
      }),
      makeElement(document, "button", {
        className: "link",
        text: "Cancel",
        attributes: { type: "button" },
        onClick: () => this.cancelTerm(),
      }),
    ]);
  }

  /** Whether the panel is open. */
  isOpen(): boolean {
    return this.choices !== null;
  }

  /** Open the panel for a paste, near a point on the screen (the caret). */
  open(
    originalText: string,
    changes: readonly Change[],
    anchor: DOMRect,
    choices: PanelChoices,
  ): void {
    this.originalText = originalText;
    this.changes = [...changes];
    this.choices = choices;
    this.hideToast();
    this.termDraft = null;
    if (!this.host.isConnected) this.document.documentElement.append(this.host);
    this.container.querySelector(".panel")?.remove();
    this.render(anchor);
    this.container.querySelector<HTMLElement>(".actions .primary")?.focus({ preventScroll: true });
  }

  /** Close the panel. */
  close(): void {
    this.choices = null;
    this.container.querySelector(".panel")?.remove();
  }

  /** Put the changed text in (Enter). */
  insertChanged(): void {
    const choices = this.choices;
    if (!choices) return;
    const text = applyChanges(this.originalText, this.changes);
    const changes = this.changes;
    this.close();
    void choices.onInsertChanged(text, changes);
  }

  /** Put the original in. */
  insertOriginal(): void {
    const choices = this.choices;
    if (!choices) return;
    this.close();
    choices.onInsertOriginal();
  }

  /** Close with nothing put in (Esc). */
  cancel(): void {
    const choices = this.choices;
    if (!choices) return;
    this.close();
    choices.onCancel();
  }

  /** Turn a change off, or back on at the rung it had. */
  private toggle(changeId: number): void {
    this.changes = this.changes.map((change) =>
      change.changeId === changeId
        ? { ...change, level: change.level > 0 ? 0 : change.onLevel }
        : change,
    );
    this.redraw();
  }

  /** Move a change a rung up or down its ladder, never below 1 (off is the box's job). */
  private step(changeId: number, direction: 1 | -1): void {
    this.changes = this.changes.map((change) => {
      if (change.changeId !== changeId) return change;
      const level = Math.min(
        change.ladder.length - 1,
        Math.max(1, (change.level || change.onLevel) + direction),
      );
      return { ...change, level, onLevel: level };
    });
    this.redraw();
  }

  /** Draw again where the panel is, the focus, the scrolling and a half-typed word kept. */
  private redraw(): void {
    const panel = this.container.querySelector<HTMLElement>(".panel");
    if (!panel) return;
    const typedWord = panel.querySelector<HTMLInputElement>(".term-text")?.value;
    if (this.termDraft !== null && typedWord !== undefined) this.termDraft = typedWord;
    const focusKey = (this.root.activeElement as HTMLElement | null)?.dataset.control;
    const scrolls = SCROLLING_PARTS.map((part) => panel.querySelector(part)?.scrollTop ?? 0);
    this.render(new DOMRect(), panel);
    SCROLLING_PARTS.forEach((part, index) => {
      const element = this.container.querySelector(part);
      if (element) element.scrollTop = scrolls[index] ?? 0;
    });
    const again =
      focusKey === undefined
        ? null
        : this.container.querySelector<HTMLButtonElement>(`[data-control="${focusKey}"]`);
    const control =
      again && !again.disabled
        ? again
        : this.container.querySelector<HTMLElement>(
            focusKey?.includes("step")
              ? `[data-control="toggle-${focusKey.split("-").at(-1)}"]`
              : ".actions .primary",
          );
    control?.focus({ preventScroll: true });
  }

  /** The paste as it will go in, each change a mark that toggles it. */
  private previewBlock(): HTMLElement {
    const document = this.document;
    const block = makeElement(document, "div", {
      className: "preview",
      attributes: { role: "group", "aria-label": "The text with its changes" },
    });
    let copiedUpTo = 0;
    for (const change of [...this.changes].sort(
      (first, second) => first.startIndex - second.startIndex,
    )) {
      const between = this.originalText.slice(copiedUpTo, change.startIndex);
      const opening = /[(["“'‘]*$/.exec(between)?.[0] ?? "";
      block.append(between.slice(0, between.length - opening.length));
      const isOn = change.level > 0;
      const shown = isOn ? (change.ladder[change.level] ?? "") : change.original;
      const mark = makeElement(document, "button", {
        className: `mark ${isOn ? change.kind : "kept"}`,
        text: shown === "" ? "⌫" : shown,
        attributes: {
          type: "button",
          "data-control": `mark-${change.changeId}`,
          title: isOn
            ? `Was “${change.original.trim()}”. Click to keep it as written.`
            : "Kept as written. Click to change it.",
        },
        onClick: () => this.toggle(change.changeId),
      });
      // A line may break beside a button, so a bracket or a comma is held to the mark it belongs to.
      const closing = /^[)\]"”'’.,;:!?]*/.exec(this.originalText.slice(change.endIndex))?.[0] ?? "";
      const held = makeElement(document, "span", { className: "held" });
      held.append(opening, mark, closing);
      block.append(held);
      copiedUpTo = change.endIndex + closing.length;
    }
    block.append(this.originalText.slice(copiedUpTo));
    return block;
  }

  /** One row of the list: the box, what changes into what, and the arrows. */
  private changeRow(change: Change): HTMLElement {
    const document = this.document;
    const isOn = change.level > 0;
    const toggle = makeElement(document, "button", {
      className: "toggle",
      text: isOn ? "✓" : "",
      attributes: {
        type: "button",
        role: "checkbox",
        "data-control": `toggle-${change.changeId}`,
        "aria-checked": String(isOn),
        "aria-label": `Change ${CATEGORY_LABELS[change.category]} “${change.original.trim()}”`,
      },
      onClick: () => this.toggle(change.changeId),
    });
    const words = makeElement(document, "span", { className: "words" }, [
      makeElement(document, "span", { className: "from", text: `${change.original.trim()} → ` }),
      makeElement(document, "span", {
        text: shownReplacement(change, isOn ? change.level : change.onLevel),
      }),
      " ",
      makeElement(document, "span", {
        className: "kind",
        text:
          change.kind === "swapped"
            ? `· ${CATEGORY_LABELS[change.category]}, swapped`
            : `· ${CATEGORY_LABELS[change.category]}`,
      }),
    ]);
    const canStep = change.kind === "generalised" && change.ladder.length > 2;
    const level = isOn ? change.level : change.onLevel;
    const steps = makeElement(document, "span", { className: "steps" });
    if (canStep) {
      steps.append(
        makeElement(document, "button", {
          className: "step",
          text: "−",
          attributes: {
            type: "button",
            "data-control": `step-more-${change.changeId}`,
            "aria-label": `Say more about “${change.original.trim()}”`,
            title: "Say more",
            ...(level <= 1 ? { disabled: "" } : {}),
          },
          onClick: () => this.step(change.changeId, -1),
        }),
        makeElement(document, "button", {
          className: "step",
          text: "+",
          attributes: {
            type: "button",
            "data-control": `step-less-${change.changeId}`,
            "aria-label": `Say less about “${change.original.trim()}”`,
            title: "Say less",
            ...(level >= change.ladder.length - 1 ? { disabled: "" } : {}),
          },
          onClick: () => this.step(change.changeId, 1),
        }),
      );
    }
    const row = makeElement(document, "li", { className: "change" }, [toggle, words, steps]);
    if (change.note) {
      row.append(makeElement(document, "span", { className: "note", text: change.note }));
    }
    return row;
  }

  /** Draw the panel near an anchor, or in place of the panel drawn before. */
  private render(anchor: DOMRect, replacing: HTMLElement | null = null): void {
    const document = this.document;
    const words = this.choices?.words ?? PASTE_WORDS;
    const madeCount = this.changes.filter((change) => change.level > 0).length;
    const summary = `${madeCount} of ${this.changes.length} ${this.changes.length === 1 ? "detail" : "details"} changed`;
    const panel = makeElement(
      document,
      "div",
      {
        className: "panel",
        attributes: {
          role: "dialog",
          "aria-modal": "true",
          "aria-label": words.title,
          "aria-describedby": "summary",
          tabindex: "-1",
        },
      },
      [
        makeElement(document, "div", { className: "brand" }, [
          makeIcon(document, 20),
          makeElement(document, "strong", { text: "Stand-In" }),
          makeElement(document, "span", {
            className: "summary",
            text: summary,
            attributes: { id: "summary", role: "status" },
          }),
        ]),
        makeElement(document, "div", { className: "body" }, [
          this.previewBlock(),
          makeElement(
            document,
            "ul",
            { className: "changes" },
            this.changes.slice(0, MOST_ROWS).map((change) => this.changeRow(change)),
          ),
          ...(this.changes.length > MOST_ROWS
            ? [
                makeElement(document, "p", {
                  className: "hint",
                  text: `And ${this.changes.length - MOST_ROWS} more, marked in the text above.`,
                }),
              ]
            : []),
          makeElement(document, "p", { className: "hint", text: MAY_MISS_LINE }),
          ...[this.alwaysHideBlock()].filter((block): block is HTMLElement => block !== null),
        ]),
        makeElement(document, "div", { className: "actions" }, [
          makeElement(
            document,
            "button",
            {
              className: "primary",
              attributes: { type: "button" },
              onClick: () => this.insertChanged(),
            },
            [words.primary, makeElement(document, "kbd", { text: "Enter" })],
          ),
          makeElement(document, "button", {
            className: "secondary",
            text: words.original,
            attributes: { type: "button" },
            onClick: () => this.insertOriginal(),
          }),
          makeElement(
            document,
            "button",
            {
              className: "secondary cancel",
              attributes: { type: "button" },
              onClick: () => this.cancel(),
            },
            [words.cancel, makeElement(document, "kbd", { text: "Esc" })],
          ),
        ]),
      ],
    );
    if (replacing) {
      panel.style.cssText = replacing.style.cssText;
      replacing.replaceWith(panel);
      return;
    }
    this.container.append(panel);
    this.place(panel, anchor);
  }

  /** Put the panel above the anchor if it fits there (chat boxes sit low), else below. */
  private place(panel: HTMLElement, anchor: DOMRect): void {
    const view = this.document.defaultView;
    const viewWidth = view?.innerWidth ?? 1024;
    const viewHeight = view?.innerHeight ?? 768;
    const size = panel.getBoundingClientRect();
    const left = Math.max(12, Math.min(anchor.left, viewWidth - size.width - 12));
    const above = anchor.top - size.height - 10;
    const top = above >= 12 ? above : Math.min(anchor.bottom + 10, viewHeight - size.height - 12);
    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(Math.max(12, top))}px`;
  }

  /** Show the toast after an automatic change: what changed, Review and Undo. */
  showToast(
    message: string,
    actions: ReadonlyArray<{ label: string; run: () => void }>,
    seconds: number,
  ): void {
    const document = this.document;
    this.hideToast();
    const toast = makeElement(
      document,
      "div",
      { className: "toast", attributes: { role: "status" } },
      [
        makeIcon(document, 18),
        makeElement(document, "span", { text: message }),
        ...actions.map((action) =>
          makeElement(document, "button", {
            className: `link ${action.label.toLowerCase()}`,
            text: action.label,
            attributes: { type: "button" },
            onClick: () => {
              this.hideToast();
              action.run();
            },
          }),
        ),
      ],
    );
    this.container.append(toast);
    this.toastTimer = (document.defaultView ?? window).setTimeout(
      () => this.hideToast(),
      seconds * 1000,
    );
  }

  /** Take the toast away. */
  hideToast(): void {
    if (this.toastTimer !== undefined) {
      clearTimeout(this.toastTimer);
      this.toastTimer = undefined;
    }
    this.container.querySelector(".toast")?.remove();
  }
}
