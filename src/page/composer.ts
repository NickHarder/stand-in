/**
 * The chat's message box, whatever editor it is: a plain `<textarea>`, or a rich editor on a
 * contenteditable element (ProseMirror on ChatGPT and Claude, Quill on Gemini). Text goes in
 * through the editor's own pipeline, never by setting its HTML, so the editor's state, its undo
 * and the site's send button stay in step:
 *
 * - a textarea or a single line: `document.execCommand("insertText")`, deprecated but still the one
 *   call that types as a person does, undo included;
 * - a single line into a rich editor: first a `beforeinput` event, for the editors that keep their
 *   own copy of the text, then `insertText` if the editor leaves it alone;
 * - several lines into a rich editor: a synthetic `paste` event carrying the text, which the editor
 *   handles as a real paste (one `insertText` per line would cost one undo step per line).
 */

/** An element a person can type into. */
export type Composer = HTMLTextAreaElement | HTMLElement;

/** Where the caret or selection was in a composer, so text can go back there. */
export type SavedSelection =
  | { readonly kind: "text-field"; readonly start: number; readonly end: number }
  | { readonly kind: "rich"; readonly range: Range | null };

/** Whether an element is a plain text field and not a rich editor. */
export function isTextField(element: Element): element is HTMLTextAreaElement {
  return element instanceof HTMLTextAreaElement;
}

/**
 * The composer an event target is in, if it is one. A one-line input is not: on a chat site it
 * searches the chats or renames one, and holding its Enter would only be in the way.
 */
export function composerOf(target: EventTarget | null): Composer | null {
  if (!(target instanceof Element)) {
    return null;
  }
  if (isTextField(target)) {
    return target;
  }
  return target.closest<HTMLElement>(
    '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]',
  );
}

/** The boxes a message can be written in. */
const COMPOSER_SELECTOR =
  'textarea, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';

/**
 * The composer an event happened in. An event out of an open shadow root names the root's host as
 * its target; its path still starts at the element itself.
 */
export function composerOfEvent(event: Event): Composer | null {
  return composerOf(event.composedPath()[0] ?? event.target);
}

/** Every composer on show under a root, those inside open shadow roots too. */
function composersUnder(root: Document | ShadowRoot): Composer[] {
  const found = [...root.querySelectorAll<HTMLElement>(COMPOSER_SELECTOR)].filter(
    (element) => element.getClientRects().length > 0,
  );
  for (const element of root.querySelectorAll("*")) {
    if (element.shadowRoot) found.push(...composersUnder(element.shadowRoot));
  }
  return found;
}

/** Whether a page has a message box on show. */
export function hasComposer(document: Document): boolean {
  return composersUnder(document).length > 0;
}

/**
 * The composer to write in now: the one the text was meant for, or, where the site has drawn its box
 * again since and thrown that one away, the only one on show.
 */
export function composerNow(meant: Composer): Composer | null {
  if (meant.isConnected) return meant;
  const onShow = composersUnder(document);
  return onShow.length === 1 ? (onShow[0] ?? null) : null;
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

/**
 * Dispatch a paste event carrying text, as the editor's own paste would get it. Stand-In's own
 * listeners pass it over, as they do every event a script made.
 */
function dispatchOwnPaste(composer: Composer, text: string, html = ""): boolean {
  const transfer = new DataTransfer();
  transfer.setData("text/plain", text);
  if (html !== "") transfer.setData("text/html", html);
  const pasteEvent = new ClipboardEvent("paste", {
    clipboardData: transfer,
    bubbles: true,
    cancelable: true,
  });
  composer.dispatchEvent(pasteEvent);
  return pasteEvent.defaultPrevented;
}

/**
 * Offer text to a rich editor as the browser does before typing. `execCommand` skips this event, so
 * an editor that keeps its own copy of the text and reads only this (Slate) would show the changed
 * words and still send the original. Returns whether the editor took it.
 */
function offeredToTheEditor(composer: Composer, text: string): boolean {
  const selection = composer.ownerDocument.getSelection();
  const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  const beforeInput = new InputEvent("beforeinput", {
    inputType: "insertText",
    data: text,
    bubbles: true,
    cancelable: true,
    composed: true,
    targetRanges: range ? [new StaticRange(range)] : [],
  });
  composer.dispatchEvent(beforeInput);
  return beforeInput.defaultPrevented;
}

/**
 * Type text into a composer at its caret, through the editor's own pipeline. Returns whether the
 * editor took it. An original pasted back brings its HTML, so its lists and links survive.
 */
export function insertIntoComposer(composer: Composer, text: string, html = ""): boolean {
  const document = composer.ownerDocument;
  const needsAPaste = !isTextField(composer) && (text.includes("\n") || html !== "");
  if (needsAPaste && dispatchOwnPaste(composer, text, html)) {
    return true;
  }
  if (!isTextField(composer) && offeredToTheEditor(composer, text)) {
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

/** How long an editor gets to notice a new selection before text goes in, in milliseconds. */
const SELECTION_SETTLES_MILLISECONDS = 30;

/**
 * Type text in place of a selection just made or put back. Editors keep a selection of their own and
 * follow the page's a moment later; Lexical (Perplexity) drops text that comes before it has.
 */
export async function insertAtNewSelection(
  composer: Composer,
  text: string,
  html = "",
): Promise<boolean> {
  await new Promise((resolve) => setTimeout(resolve, SELECTION_SETTLES_MILLISECONDS));
  return insertIntoComposer(composer, text, html);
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
