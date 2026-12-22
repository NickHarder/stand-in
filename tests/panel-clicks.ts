/** Reaching into Stand-In's closed shadow root from an end-to-end test. */
import type { Page } from "playwright";

/** Click an element of Stand-In's closed shadow root, found by its class, through the DevTools protocol. */
export async function clickInPanel(page: Page, className: string): Promise<void> {
  const session = await page.context().newCDPSession(page);
  type Node = {
    backendNodeId: number;
    attributes?: string[];
    children?: Node[];
    shadowRoots?: Node[];
  };
  const { root } = (await session.send("DOM.getDocument", { depth: -1, pierce: true })) as {
    root: Node;
  };
  const find = (node: Node): Node | undefined => {
    const attributes = node.attributes ?? [];
    if (attributes[attributes.indexOf("class") + 1] === className) return node;
    for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) {
      const found = find(child);
      if (found) return found;
    }
    return undefined;
  };
  const target = find(root);
  if (!target) throw new Error(`Nothing with class ${className} in the panel.`);
  const { model } = (await session.send("DOM.getBoxModel", {
    backendNodeId: target.backendNodeId,
  })) as { model: { border: number[] } };
  await session.detach();
  const [left = 0, top = 0, , , right = 0, bottom = 0] = model.border;
  await page.mouse.click((left + right) / 2, (top + bottom) / 2);
}
