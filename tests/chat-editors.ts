/**
 * The editors chat sites write their message boxes with, each on a page of its own, bundled by
 * `chat-editors.e2e.ts` and served at a chat site's address: ProseMirror (ChatGPT, Claude), Quill
 * (Gemini) and Lexical (Perplexity). Each sends on Enter from its own key handler and then clears
 * itself, and pushes what it sent to `window.sentMessages`, as the real sites' editors do.
 */
import { registerRichText } from "@lexical/rich-text";
import {
  $createParagraphNode,
  $getRoot,
  COMMAND_PRIORITY_HIGH,
  createEditor,
  KEY_ENTER_COMMAND,
} from "lexical";
import { exampleSetup } from "prosemirror-example-setup";
import { keymap } from "prosemirror-keymap";
import { schema } from "prosemirror-schema-basic";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import Quill from "quill";

/** What the page has sent, for the test to read. */
const sentMessages: string[] = [];
Object.assign(window, { sentMessages });

/** Where the editor goes. */
const place = document.getElementById("editor") as HTMLElement;

/** ProseMirror, its Enter sending before the editor's own Enter splits the paragraph. */
function startProseMirror(): void {
  const view = new EditorView(place, {
    state: EditorState.create({
      schema,
      plugins: [
        keymap({
          Enter: (state, dispatch) => {
            sentMessages.push(state.doc.textBetween(0, state.doc.content.size, "\n"));
            dispatch?.(state.tr.delete(0, state.doc.content.size));
            return true;
          },
        }),
        ...exampleSetup({ schema, menuBar: false }),
      ],
    }),
  });
  view.dom.id = "composer";
}

/** Quill, its Enter bound ahead of its own. */
function startQuill(): void {
  const quill = new Quill(place, {
    modules: {
      keyboard: {
        bindings: {
          send: {
            key: "Enter",
            handler: (): boolean => {
              sentMessages.push(quill.getText().trimEnd());
              quill.setText("");
              return false;
            },
          },
        },
      },
    },
  });
  quill.root.id = "composer";
}

/** Lexical, its Enter command answered before the rich text plugin's. */
function startLexical(): void {
  const editor = createEditor({ namespace: "chat", onError: (error) => console.error(error) });
  place.contentEditable = "true";
  place.id = "composer";
  editor.setRootElement(place);
  registerRichText(editor);
  editor.registerCommand(
    KEY_ENTER_COMMAND,
    (event) => {
      event?.preventDefault();
      sentMessages.push($getRoot().getTextContent());
      $getRoot().clear().append($createParagraphNode()).selectEnd();
      return true;
    },
    COMMAND_PRIORITY_HIGH,
  );
  editor.update(() => {
    $getRoot().append($createParagraphNode());
  });
}

/**
 * An editor that keeps its own copy of the text and changes it only on `beforeinput` and `paste`, as
 * Slate does: what it shows is never read back, so text that skips those events is not sent.
 */
function startOwnCopy(): void {
  let copy = "";
  place.contentEditable = "true";
  place.id = "composer";
  const typeIn = (event: Event, text: string): void => {
    event.preventDefault();
    const selection = getSelection();
    const range = document.createRange();
    range.selectNodeContents(place);
    if (selection?.anchorNode)
      range.setEnd(selection.getRangeAt(0).startContainer, selection.getRangeAt(0).startOffset);
    const start = range.toString().length;
    const end = start + (selection?.toString().length ?? 0);
    copy = copy.slice(0, start) + text + copy.slice(end);
    place.textContent = copy;
    if (place.firstChild) selection?.collapse(place.firstChild, start + text.length);
  };
  place.addEventListener("beforeinput", (event) => typeIn(event, event.data ?? ""));
  place.addEventListener("paste", (event) =>
    typeIn(event, event.clipboardData?.getData("text/plain") ?? ""),
  );
  place.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    sentMessages.push(copy);
    copy = "";
    place.textContent = "";
  });
}

const starters: Readonly<Record<string, () => void>> = {
  prosemirror: startProseMirror,
  quill: startQuill,
  lexical: startLexical,
  "own-copy": startOwnCopy,
};
starters[location.pathname.slice(1)]?.();
