/**
 * The welcome page's try-it box: the same rewriter the chat sites get, run on whatever the person
 * types, with each change marked. It runs in this page alone.
 */
import { findChanges } from "./core/rewrite.ts";

/** Draw the rewritten text, each change in a mark, built as text nodes, never HTML. */
function drawResult(text: string, result: HTMLElement): void {
  const changes = findChanges(text);
  result.replaceChildren();
  let copiedUpTo = 0;
  for (const change of changes) {
    result.append(text.slice(copiedUpTo, change.startIndex));
    const shown = change.level > 0 ? (change.ladder[change.level] ?? "") : change.original;
    if (shown.trim() !== "" || change.level === 0) {
      const mark = document.createElement("mark");
      mark.className = change.level > 0 ? change.kind : "kept";
      mark.title = change.level > 0 ? `Was “${change.original.trim()}”` : change.note;
      mark.textContent = shown;
      result.append(mark);
    }
    copiedUpTo = change.endIndex;
  }
  result.append(text.slice(copiedUpTo));
}

const input = document.getElementById("try-input") as HTMLTextAreaElement | null;
const result = document.getElementById("try-result");
if (input && result) {
  drawResult(input.value, result);
  input.addEventListener("input", () => drawResult(input.value, result));
}
