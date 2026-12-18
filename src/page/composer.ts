/**
 * The chat's message box, whatever editor it is: a plain `<textarea>`, or a rich editor on a
 * contenteditable element (ProseMirror on ChatGPT and Claude, Quill on Gemini). Text goes in
 * through the editor's own pipeline, never by setting its HTML, so the editor's state, its undo
 * and the site's send button stay in step:
 *
 * - a textarea or a single line: `document.execCommand("insertText")`, deprecated but still the one
 *   call that types as a person does, undo included;
 * - several lines into a rich editor: a synthetic `paste` event carrying the text, which the editor
 *   handles as a real paste (one `insertText` per line would cost one undo step per line).
 */

/** An element a person can type into. */
export type Composer = HTMLTextAreaElement | HTMLInputElement | HTMLElement;

/** Where the caret or selection was in a composer, so text can go back there. */
export type SavedSelection =
  | { readonly kind: "text-field"; readonly start: number; readonly end: number }
  | { readonly kind: "rich"; readonly range: Range | null };

/** Marks a paste event Stand-In made itself, so its own listener lets it through. */
export const OWN_PASTE_MARK = "standInOwnPaste";

/** Whether an element is a text field (textarea or text input). */
export function isTextField(element: Element): element is HTMLTextAreaElement | HTMLInputElement {
  return (
    element instanceof HTMLTextAreaElement ||
    (element instanceof HTMLInputElement && /^(?:text|search|)$/.test(element.type))
  );
}

/** The composer an event target is in, if it is one. */
export function composerOf(target: EventTarget | null): Composer | null {
  if (!(target instanceof Element)) {
    return null;
  }
  if (isTextField(target)) {
    return target;
  }
  const editable = target.closest<HTMLElement>(
    '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]',
  );
  return editable;
}

/** Remember where the caret is in a composer. */
export function saveSelection(composer: Composer): SavedSelection {
  if (isTextField(composer)) {
    return {
      kind: "text-field",
      start: composer.selectionStart ?? composer.value.length,
      end: composer.selectionEnd ?? composer.value.length,
    };
  }
  const selection = composer.ownerDocument.getSelection();
  const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0).cloneRange() : null;
  return { kind: "rich", range };
}

/** Put the caret back where it was, focusing the composer. */
export function restoreSelection(composer: Composer, saved: SavedSelection): void {
  composer.focus({ preventScroll: true });
  if (saved.kind === "text-field" && isTextField(composer)) {
    composer.setSelectionRange(saved.start, saved.end);
    return;
  }
  if (saved.kind === "rich" && saved.range && composer.contains(saved.range.startContainer)) {
    const selection = composer.ownerDocument.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(saved.range);
  }
}

/** Dispatch a paste event carrying text, as the editor's own paste would get it. */
function dispatchOwnPaste(composer: Composer, text: string): boolean {
  const transfer = new DataTransfer();
  transfer.setData("text/plain", text);
  const pasteEvent = new ClipboardEvent("paste", {
    clipboardData: transfer,
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(pasteEvent, OWN_PASTE_MARK, { value: true });
  composer.dispatchEvent(pasteEvent);
  return pasteEvent.defaultPrevented;
}

/**
 * Type text into a composer at its caret, through the editor's own pipeline. Returns whether the
 * editor took it.
 */
export function insertIntoComposer(composer: Composer, text: string): boolean {
  const document = composer.ownerDocument;
  const isRichMultiline = !isTextField(composer) && text.includes("\n");
  if (isRichMultiline && dispatchOwnPaste(composer, text)) {
    return true;
  }
  if (document.execCommand("insertText", false, text)) {
    return true;
  }
  if (isTextField(composer)) {
    composer.setRangeText(
      text,
      composer.selectionStart ?? composer.value.length,
      composer.selectionEnd ?? composer.value.length,
      "end",
    );
    composer.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }),
    );
    return true;
  }
  return dispatchOwnPaste(composer, text);
}

/**
 * Select the last place a text appears in a composer, so typing replaces it (the toast's Undo
 * puts the original back this way). Whitespace is ignored when matching, since a rich editor
 * keeps line breaks as blocks, not characters. Returns whether it was found.
 */
export function selectInsertedText(composer: Composer, insertedText: string): boolean {
  composer.focus({ preventScroll: true });
  if (isTextField(composer)) {
    const start = composer.value.lastIndexOf(insertedText);
    if (start === -1) {
      return false;
    }
    composer.setSelectionRange(start, start + insertedText.length);
    return true;
  }
  const document = composer.ownerDocument;
  const walker = document.createTreeWalker(composer, NodeFilter.SHOW_TEXT);
  const characters: Array<{ node: Text; offset: number }> = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const textNode = node as Text;
    const value = textNode.data;
    for (let offset = 0; offset < value.length; offset += 1) {
      if (!/\s/.test(value.charAt(offset))) {
        characters.push({ node: textNode, offset });
      }
    }
  }
  const haystack = characters
    .map((position) => position.node.data.charAt(position.offset))
    .join("");
  const needle = insertedText.replace(/\s+/g, "");
  const found = haystack.lastIndexOf(needle);
  const first = characters[found];
  const last = characters[found + needle.length - 1];
  if (found === -1 || !first || !last) {
    return false;
  }
  const range = document.createRange();
  range.setStart(first.node, first.offset);
  range.setEnd(last.node, last.offset + 1);
  const selection = document.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  return true;
}

/** The whole text of a composer, as the person reads it. */
export function composerText(composer: Composer): string {
  return isTextField(composer) ? composer.value : composer.innerText;
}

/** Select everything in a composer, so typing replaces it. */
export function selectWholeComposer(composer: Composer): void {
  composer.focus({ preventScroll: true });
  if (isTextField(composer)) {
    composer.select();
    return;
  }
  const range = composer.ownerDocument.createRange();
  range.selectNodeContents(composer);
  const selection = composer.ownerDocument.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** The elements that end a block of text in a rich editor. */
const BLOCK_SELECTOR = "p, div, li, h1, h2, h3, h4, h5, h6, blockquote, pre, td, th";

/** One text node of a rich composer, and where its text starts in `TextMap.text`. */
export interface TextPiece {
  readonly node: Text;
  readonly start: number;
}

/** A rich composer's text, made of its text nodes, with where each node sits in it. */
export interface TextMap {
  readonly text: string;
  readonly pieces: readonly TextPiece[];
}

/**
 * A rich composer's text built from its text nodes, a line break between blocks, so an offset in
 * the text leads back to a node and an offset in it.
 */
export function textMapOf(composer: HTMLElement): TextMap {
  const walker = composer.ownerDocument.createTreeWalker(composer, NodeFilter.SHOW_TEXT);
  const pieces: TextPiece[] = [];
  let text = "";
  let lastBlock: Element | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const textNode = node as Text;
    const block = textNode.parentElement?.closest(BLOCK_SELECTOR) ?? composer;
    if (pieces.length > 0 && block !== lastBlock) {
      text += "\n";
    }
    lastBlock = block;
    pieces.push({ node: textNode, start: text.length });
    text += textNode.data;
  }
  return { text, pieces };
}
