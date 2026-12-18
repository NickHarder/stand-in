/**
 * Showing the real details in the chat's replies, when the person turns it on in the settings:
 * a reply that says "Jane Doe" reads "Sarah Lee" on their screen. Only the text drawn in this tab
 * changes; nothing is sent, and the chat's own record keeps the stand-in.
 *
 * It is off by default: the real details then sit in the chat page itself, where the site's own
 * scripts could read them, which is the very thing Stand-In keeps them from.
 */
import type { StandInVault } from "../core/stand-ins.ts";

/** Escape a string for a regular expression. */
function escapedForPattern(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whether a text node is in a place Stand-In must not touch: a box being typed in, or its own UI. */
function isUntouchable(node: Node): boolean {
  const parent = node.parentElement;
  if (!parent) return true;
  return Boolean(
    parent.closest(
      '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"], textarea, input, script, style, stand-in-panel',
    ),
  );
}

/** Put the originals back in every text node under a root. */
function restoreUnder(root: Node, vault: StandInVault): void {
  const restorations = vault.restorations();
  if (restorations.length === 0) return;
  const pattern = new RegExp(
    `(?<![\\p{L}\\d])(?:${restorations.map((entry) => escapedForPattern(entry.standIn)).join("|")})(?![\\p{L}\\d])`,
    "gu",
  );
  const originalByStandIn = new Map(restorations.map((entry) => [entry.standIn, entry.original]));
  const document = root.ownerDocument ?? (root as Document);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    textNodes.push(node as Text);
  }
  for (const textNode of textNodes) {
    if (isUntouchable(textNode)) continue;
    pattern.lastIndex = 0;
    if (!pattern.test(textNode.data)) continue;
    const restored = textNode.data.replace(
      pattern,
      (standIn) => originalByStandIn.get(standIn) ?? standIn,
    );
    if (restored !== textNode.data) {
      textNode.data = restored;
    }
  }
}

/** Watch the page and restore the originals in what it draws; returns a function that stops. */
export function watchReplies(document: Document, vault: StandInVault): () => void {
  let pending = false;
  const pendingRoots = new Set<Node>();
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      pendingRoots.add(
        mutation.type === "characterData"
          ? (mutation.target.parentNode ?? mutation.target)
          : mutation.target,
      );
    }
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const roots = [...pendingRoots];
      pendingRoots.clear();
      for (const root of roots) {
        if (root.isConnected) restoreUnder(root, vault);
      }
    });
  });
  restoreUnder(document.body, vault);
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  return () => observer.disconnect();
}
