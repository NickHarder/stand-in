/**
 * Marks over the message box as the person types: each detail Stand-In would change is tinted and
 * underlined where it stands, and a small badge above the box counts them and opens the panel.
 * Nothing in the chat's own box changes: the marks are drawn in Stand-In's closed shadow root, at
 * the places the box's text occupies on screen.
 *
 * - In a rich editor, a detail's place comes from a DOM range over its text nodes.
 * - In a textarea, which has no ranges over its text, a hidden copy of the box with the same font,
 *   width and padding is laid over it, and the detail's place is read from a span in the copy.
 */
import type { Change } from "../core/types.ts";
import { type Composer, isTextField, type TextMap, textMapOf } from "./composer.ts";
import { makeElement, makeIcon } from "./dom.ts";

/** The text the marks were found in, and the changes found in it. */
export interface MarkedText {
  readonly text: string;
  readonly changes: readonly Change[];
}

/** A box on the screen, in CSS pixels from the viewport's corner. */
interface ScreenBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** The style properties a textarea's copy takes from it, so its text wraps the same way. */
const COPIED_STYLE_PROPERTIES = [
  "box-sizing",
  "width",
  "height",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "letter-spacing",
  "line-height",
  "text-transform",
  "text-indent",
  "word-spacing",
  "tab-size",
] as const;

/** The marks and the badge, drawn in a layer of Stand-In's shadow root. */
export class LiveMarks {
  private readonly document: Document;
  private readonly layer: HTMLElement;
  private readonly onReview: () => void;

  constructor(document: Document, container: HTMLElement, onReview: () => void) {
    this.document = document;
    this.onReview = onReview;
    this.layer = makeElement(document, "div", { className: "live" });
    container.append(this.layer);
  }

  /** The text a composer's marks are found in: a textarea's value, or a rich editor's text map. */
  textOf(composer: Composer): string {
    return isTextField(composer) ? composer.value : textMapOf(composer).text;
  }

  /** Draw the marks of the changes made, over a composer; none clears them. */
  show(composer: Composer, marked: MarkedText): void {
    this.clear();
    const made = marked.changes.filter((change) => change.level > 0);
    if (made.length === 0) return;
    const composerBox = composer.getBoundingClientRect();
    const boxes = isTextField(composer)
      ? this.boxesInTextField(composer, marked.text, made)
      : this.boxesInRichEditor(textMapOf(composer), marked.text, made);
    for (const box of boxes) {
      const clipped = clippedTo(box, composerBox);
      if (clipped === null) continue;
      const mark = makeElement(this.document, "div", { className: "live-mark" });
      mark.style.left = `${clipped.left}px`;
      mark.style.top = `${clipped.top}px`;
      mark.style.width = `${clipped.width}px`;
      mark.style.height = `${clipped.height}px`;
      this.layer.append(mark);
    }
    const count = made.length;
    const badge = makeElement(
      this.document,
      "button",
      {
        className: "live-badge",
        attributes: {
          type: "button",
          title: "Stand-In found details that point to you. Click to see the changes.",
        },
        onClick: () => this.onReview(),
      },
      [makeIcon(this.document, 14), `${count} ${count === 1 ? "detail" : "details"}`],
    );
    this.layer.append(badge);
    const badgeBox = badge.getBoundingClientRect();
    const view = this.document.defaultView;
    const viewWidth = view?.innerWidth ?? 1024;
    const left = Math.min(composerBox.right - badgeBox.width, viewWidth - badgeBox.width - 8);
    const above = composerBox.top - badgeBox.height - 6;
    badge.style.left = `${Math.round(Math.max(8, left))}px`;
    badge.style.top = `${Math.round(above >= 4 ? above : composerBox.bottom + 6)}px`;
  }

  /** Take every mark and the badge away. */
  clear(): void {
    this.layer.replaceChildren();
  }

  /** The screen boxes of changes in a rich editor, from ranges over its text nodes. */
  private boxesInRichEditor(
    map: TextMap,
    markedText: string,
    changes: readonly Change[],
  ): ScreenBox[] {
    if (map.text !== markedText) return [];
    const boxes: ScreenBox[] = [];
    for (const change of changes) {
      const start = positionAt(map, change.startIndex);
      const end = positionAt(map, change.endIndex);
      if (!start || !end) continue;
      const range = this.document.createRange();
      range.setStart(start.node, start.offset);
      range.setEnd(end.node, end.offset);
      for (const rectangle of range.getClientRects()) {
        boxes.push(rectangle);
      }
    }
    return boxes;
  }

  /** The screen boxes of changes in a textarea, from a hidden copy of it laid over it. */
  private boxesInTextField(
    field: HTMLTextAreaElement | HTMLInputElement,
    markedText: string,
    changes: readonly Change[],
  ): ScreenBox[] {
    if (field.value !== markedText) return [];
    const view = this.document.defaultView;
    if (!view) return [];
    const style = view.getComputedStyle(field);
    const copy = makeElement(this.document, "div", { className: "live-copy" });
    for (const property of COPIED_STYLE_PROPERTIES) {
      copy.style.setProperty(property, style.getPropertyValue(property));
    }
    const fieldBox = field.getBoundingClientRect();
    copy.style.left = `${fieldBox.left}px`;
    copy.style.top = `${fieldBox.top}px`;
    copy.style.whiteSpace = field instanceof HTMLTextAreaElement ? "pre-wrap" : "pre";
    const spans: HTMLElement[] = [];
    let copiedUpTo = 0;
    for (const change of [...changes].sort(
      (first, second) => first.startIndex - second.startIndex,
    )) {
      copy.append(markedText.slice(copiedUpTo, change.startIndex));
      const span = makeElement(this.document, "span", {
        text: markedText.slice(change.startIndex, change.endIndex),
      });
      spans.push(span);
      copy.append(span);
      copiedUpTo = change.endIndex;
    }
    copy.append(`${markedText.slice(copiedUpTo)}\u200b`);
    this.layer.append(copy);
    const boxes = spans.flatMap((span) =>
      [...span.getClientRects()].map((rectangle) => ({
        left: rectangle.left - field.scrollLeft,
        top: rectangle.top - field.scrollTop,
        width: rectangle.width,
        height: rectangle.height,
      })),
    );
    copy.remove();
    return boxes;
  }
}

/** The text node and the offset in it at an offset of a text map. */
function positionAt(map: TextMap, offset: number): { node: Text; offset: number } | null {
  for (let index = map.pieces.length - 1; index >= 0; index -= 1) {
    const piece = map.pieces[index];
    if (piece && piece.start <= offset) {
      return { node: piece.node, offset: Math.min(offset - piece.start, piece.node.length) };
    }
  }
  return null;
}

/** A box cut to the part inside another, or null when nothing of it is inside. */
function clippedTo(box: ScreenBox, frame: DOMRect): ScreenBox | null {
  const left = Math.max(box.left, frame.left);
  const top = Math.max(box.top, frame.top);
  const right = Math.min(box.left + box.width, frame.right);
  const bottom = Math.min(box.top + box.height, frame.bottom);
  if (right <= left || bottom <= top) return null;
  return { left, top, width: right - left, height: bottom - top };
}
