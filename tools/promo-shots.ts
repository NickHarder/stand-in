/**
 * Take the pictures Stand-In's store images and promo videos show, from the real, built extension
 * (`dist/`), in Playwright's Chromium, on the made-up chat page `store/demo-chat.html`: the paste
 * as it goes in without Stand-In; the preview panel Stand-In opens over it; the panel after a
 * change is kept and another is made vaguer; the message box with the changes pasted; the popup in
 * Preview and in Auto; and the welcome page. The demo page is served at a chat address so the
 * extension acts on it, and every other request is refused, so nothing reaches a chat site.
 * `tools/make-store-images.ts` and `tools/make-promo-videos.ts` frame them.
 */
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type BrowserContext, type CDPSession, chromium, type Page } from "playwright";

/** The repository's root, one folder above this tool. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");

/** The built extension, which `npm run build` writes. */
const BUILT_EXTENSION_FOLDER = join(REPOSITORY_ROOT, "dist");

/** The demo chat page, and the address it is served at. */
const DEMO_CHAT_FILE = join(REPOSITORY_ROOT, "store", "demo-chat.html");
const DEMO_CHAT_ADDRESS = "https://chatgpt.com/";

/** The chat page's viewport, in CSS pixels. */
export const CHAT_VIEWPORT = { width: 1040, height: 760 } as const;

/** The popup's width, in CSS pixels (`src/popup.html`). */
export const POPUP_WIDTH_PIXELS = 320;

/** What the made-up person pastes: a question for a chat, with a good deal of them in it. */
export const DEMO_PASTE =
  "Hi, I'm Maria Gonzalez, 34, a nurse in Boise. My son Diego (8) was just diagnosed with ADHD. Can you help me write a note to his teacher, Mr. Patterson, asking for extra time on tests? Reach me at maria.gonzalez@mail.example or (208) 555-0143.";

/** The details of the paste the problem scene rings, as written. */
export const DEMO_DETAILS = [
  "Maria Gonzalez",
  "34",
  "Boise",
  "Diego",
  "(8)",
  "Patterson",
  "maria.gonzalez@mail.example",
  "(208) 555-0143",
] as const;

/** A box on a picture, in its CSS pixels. */
export interface PictureBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The message box in a narrow window and enlarged, so a picture's text can be read when small. */
export interface CloseUp {
  /** The message box with the paste in, without Stand-In and with it. */
  readonly boxWithout: Buffer;
  readonly boxWith: Buffer;
  /** Where the message box and each of `DEMO_DETAILS` are on the page without Stand-In. */
  readonly boxOnPage: PictureBox;
  readonly detailBoxesOnPage: readonly PictureBox[];
}

/** The style that makes the demo page's message box narrow and half as large again. */
const CLOSE_UP_CSS = ".box { width: 484px !important; zoom: 1.5; } h1 { display: none; }";

/** The pictures, as PNG bytes at twice their CSS pixels, with the boxes the videos point at. */
export interface PromoShots {
  /** The chat page with the paste in, as copied, without Stand-In. */
  readonly pageWithout: Buffer;
  /** The chat page with Stand-In's panel open over the held paste. */
  readonly pageWithPanel: Buffer;
  /** The chat page with the changed paste in. */
  readonly pageWith: Buffer;
  /** The message box alone, without Stand-In and with it. */
  readonly boxWithout: Buffer;
  readonly boxWith: Buffer;
  /** The same two, close up. */
  readonly closeUp: CloseUp;
  /** The panel alone, as it opens, and after "34" is kept and "Boise" made vaguer. */
  readonly panel: Buffer;
  readonly panelAdjusted: Buffer;
  /** The popup on the chat, in Preview and after Auto is pressed. */
  readonly popupPreview: Buffer;
  readonly popupAuto: Buffer;
  /** The welcome page, as it opens on install. */
  readonly welcome: Buffer;
  /** Where the message box and the panel are on the chat page. */
  readonly boxOnPage: PictureBox;
  readonly panelOnPage: PictureBox;
  /** Each of `DEMO_DETAILS` on the page without Stand-In. */
  readonly detailBoxesOnPage: readonly PictureBox[];
  /** The panel's "+" on Boise's row and its box on 34's row, on the panel. */
  readonly sayLessOnPanel: PictureBox;
  readonly keepOnPanel: PictureBox;
  /** How far down the panel its message and first four rows reach, before and after the clicks. */
  readonly fourRowsHeight: { readonly asOpened: number; readonly adjusted: number };
  /** The popup's size, and its Auto button on it. */
  readonly popupSize: { readonly width: number; readonly height: number };
  readonly autoButtonOnPopup: PictureBox;
  /** The message box as the first words of the demo text are typed, a picture after each word,
   * close up, with Stand-In's live marks and its count above the box; all taken in `typingClip`. */
  readonly typingFrames: readonly Buffer[];
  readonly typingClip: PictureBox;
}

/** How much of the demo text the typing pictures type: up to the son's age. */
export const TYPED_TEXT = DEMO_PASTE.slice(0, DEMO_PASTE.indexOf("(8)") + 3);

/** The room above the message box the typing pictures keep, for Stand-In's count badge. */
const BADGE_ROOM_PIXELS = 40;

/** Thrown when the extension does not act on the demo page, so nothing is drawn without it. */
class ExtensionNotActingError extends Error {
  override readonly name = "ExtensionNotActingError";
}

/** Open Chromium on a fresh profile, with the built extension or without, serving the demo page. */
async function openChromium(withExtension: boolean): Promise<BrowserContext> {
  const profileFolder = mkdtempSync(join(tmpdir(), "stand-in-promo-"));
  const extensionArguments = withExtension
    ? [
        `--disable-extensions-except=${BUILT_EXTENSION_FOLDER}`,
        `--load-extension=${BUILT_EXTENSION_FOLDER}`,
      ]
    : [];
  const context = await chromium.launchPersistentContext(profileFolder, {
    channel: "chromium",
    locale: "en-US",
    colorScheme: "light",
    deviceScaleFactor: 2,
    permissions: ["clipboard-read", "clipboard-write"],
    args: extensionArguments,
  });
  await context.route("**/*", async (route) => {
    const requestAddress = route.request().url();
    if (requestAddress.startsWith("chrome-extension://")) {
      await route.continue();
      return;
    }
    if (requestAddress !== DEMO_CHAT_ADDRESS) {
      await route.abort();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: readFileSync(DEMO_CHAT_FILE, "utf8"),
    });
  });
  return context;
}

/** Open the chat page and paste the demo text into its message box, as a person would. */
async function chatWithPaste(context: BrowserContext, isCloseUp = false): Promise<Page> {
  const page = await context.newPage();
  await page.setViewportSize(CHAT_VIEWPORT);
  await page.goto(DEMO_CHAT_ADDRESS, { waitUntil: "load" });
  if (isCloseUp) await page.addStyleTag({ content: CLOSE_UP_CSS });
  await page.evaluate(async (text) => navigator.clipboard.writeText(text), DEMO_PASTE);
  await page.click("#composer");
  await page.keyboard.press("ControlOrMeta+V");
  await page.waitForTimeout(400);
  await page.mouse.move(0, 0);
  return page;
}

/** An element's box on its page, as a plain object. */
async function boxOf(page: Page, selector: string): Promise<PictureBox> {
  const box = await page.locator(selector).boundingBox();
  if (box === null) throw new ExtensionNotActingError(`Nothing on the page at ${selector}.`);
  return box;
}

/** Where each of the details is in the message box, by the text's own ranges. */
async function detailBoxesOf(page: Page): Promise<PictureBox[]> {
  return page.evaluate((details) => {
    const composer = document.getElementById("composer");
    const textNode = composer?.firstChild;
    const text = textNode?.textContent ?? "";
    return details.map((detail) => {
      const start = text.indexOf(detail);
      const range = document.createRange();
      if (textNode && start >= 0) {
        range.setStart(textNode, start);
        range.setEnd(textNode, start + detail.length);
      }
      const rectangle = range.getBoundingClientRect();
      return { x: rectangle.x, y: rectangle.y, width: rectangle.width, height: rectangle.height };
    });
  }, DEMO_DETAILS);
}

/** The message box after Stand-In's panel is accepted, as a picture. */
async function changedBox(context: BrowserContext, isCloseUp: boolean): Promise<Buffer> {
  const page = await chatWithPaste(context, isCloseUp);
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => document.getElementById("composer")?.textContent?.includes("Jane Doe") === true,
  );
  await page.mouse.move(0, 0);
  await page.waitForTimeout(200);
  const picture = await page.screenshot({ clip: grown(await boxOf(page, ".box"), 1) });
  await page.close();
  return picture;
}

/** One node of the DOM as the DevTools protocol gives it, shadow roots included. */
interface ProtocolNode {
  readonly backendNodeId: number;
  readonly nodeName: string;
  readonly nodeValue?: string;
  readonly attributes?: readonly string[];
  readonly children?: readonly ProtocolNode[];
  readonly shadowRoots?: readonly ProtocolNode[];
}

/** Every node under a node, shadow roots (closed ones too) included. */
function allNodesUnder(node: ProtocolNode): ProtocolNode[] {
  const below = [...(node.children ?? []), ...(node.shadowRoots ?? [])];
  return [node, ...below.flatMap(allNodesUnder)];
}

/** A node's class attribute. */
function classOf(node: ProtocolNode): string {
  const attributes = node.attributes ?? [];
  const classIndex = attributes.indexOf("class");
  return classIndex >= 0 ? (attributes[classIndex + 1] ?? "") : "";
}

/** The text under a node. */
function textUnder(node: ProtocolNode): string {
  return allNodesUnder(node)
    .filter((child) => child.nodeName === "#text")
    .map((child) => child.nodeValue ?? "")
    .join("");
}

/**
 * The panel lives in a closed shadow root, which no selector reaches; the DevTools protocol reads
 * through it. Find the panel, its "+" on the row of a change and the box on the row of another.
 */
async function panelBoxesOf(
  session: CDPSession,
  sayLessRowText: string,
  keepRowText: string,
): Promise<{ panel: PictureBox; sayLess: PictureBox; keep: PictureBox; fourRowsHeight: number }> {
  const { root } = (await session.send("DOM.getDocument", { depth: -1, pierce: true })) as {
    root: ProtocolNode;
  };
  const nodes = allNodesUnder(root);
  const panelNode = nodes.find((node) => classOf(node) === "panel");
  const rows = nodes.filter((node) => classOf(node) === "change");
  const rowOf = (original: string): ProtocolNode | undefined =>
    rows.find((row) =>
      allNodesUnder(row).some(
        (node) => classOf(node) === "from" && textUnder(node).startsWith(`${original} →`),
      ),
    );
  const sayLessRow = rowOf(sayLessRowText);
  const keepRow = rowOf(keepRowText);
  const sayLessNode = sayLessRow
    ? allNodesUnder(sayLessRow).find((node) => classOf(node) === "step" && textUnder(node) === "+")
    : undefined;
  const keepNode = keepRow
    ? allNodesUnder(keepRow).find((node) => classOf(node) === "toggle")
    : undefined;
  if (!panelNode || !sayLessNode || !keepNode) {
    throw new ExtensionNotActingError("Stand-In's panel did not open: run `npm run build`.");
  }
  const boxOfNode = async (node: ProtocolNode): Promise<PictureBox> => {
    const { model } = (await session.send("DOM.getBoxModel", {
      backendNodeId: node.backendNodeId,
    })) as { model: { border: number[] } };
    const [left = 0, top = 0, , , right = 0, bottom = 0] = model.border;
    return { x: left, y: top, width: right - left, height: bottom - top };
  };
  const panel = await boxOfNode(panelNode);
  const fifthRow = rows[4] ? await boxOfNode(rows[4]) : null;
  return {
    panel,
    fourRowsHeight: (fifthRow?.y ?? panel.y + panel.height) - panel.y,
    sayLess: await boxOfNode(sayLessNode),
    keep: await boxOfNode(keepNode),
  };
}

/** A box moved so it is measured from another box's corner. */
function within(box: PictureBox, frame: PictureBox): PictureBox {
  return { x: box.x - frame.x, y: box.y - frame.y, width: box.width, height: box.height };
}

/** A box grown by a margin on every side. */
function grown(box: PictureBox, marginPixels: number): PictureBox {
  return {
    x: box.x - marginPixels,
    y: box.y - marginPixels,
    width: box.width + marginPixels * 2,
    height: box.height + marginPixels * 2,
  };
}

/** The popup page, told it is open on the demo chat, before its script draws it. */
async function popupOnTheChat(context: BrowserContext, extensionId: string): Promise<Page> {
  const popup = await context.newPage();
  await popup.setViewportSize({ width: POPUP_WIDTH_PIXELS, height: 400 });
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  // Opened as a tab, the popup is its own active tab: tell it the chat is, and draw it again.
  await popup.evaluate(async (chatAddress) => {
    const tabs = chrome.tabs as unknown as {
      query: () => Promise<{ id: number; url: string }[]>;
      sendMessage: () => Promise<{ hasMessageBox: boolean }>;
    };
    tabs.query = async () => [{ id: 1, url: chatAddress }];
    // The demo chat answers as a chat does.
    tabs.sendMessage = async () => ({ hasMessageBox: true });
    // The demo chat loads no trackers, so Chrome's count for it is none.
    const rules = chrome.declarativeNetRequest as unknown as {
      getMatchedRules: () => Promise<{ rulesMatchedInfo: unknown[] }>;
    };
    rules.getMatchedRules = async () => ({ rulesMatchedInfo: [] });
    document.getElementById("not-a-chat")?.setAttribute("hidden", "");
    const script = document.createElement("script");
    script.src = "popup.js";
    document.body.append(script);
    await new Promise((resolve) => script.addEventListener("load", resolve));
  }, DEMO_CHAT_ADDRESS);
  await popup.waitForFunction(
    () => document.querySelector('.modes [aria-pressed="true"]') !== null,
  );
  return popup;
}

/** Take a popup, its full height. */
async function pictureOfPopup(popup: Page): Promise<Buffer> {
  await popup.mouse.move(0, 0);
  await popup.waitForTimeout(200);
  const bodyHeightPixels = await popup.evaluate(() => document.body.scrollHeight);
  return popup.screenshot({
    clip: { x: 0, y: 0, width: POPUP_WIDTH_PIXELS, height: bodyHeightPixels },
  });
}

/** Read the extension's id from its service worker. */
async function extensionIdOf(context: BrowserContext): Promise<string> {
  const [runningWorker] = context.serviceWorkers();
  const backgroundWorker = runningWorker ?? (await context.waitForEvent("serviceworker"));
  return new URL(backgroundWorker.url()).host;
}

/** Take every picture the store images and promo videos need. */
export async function takePromoShots(): Promise<PromoShots> {
  const plainContext = await openChromium(false);
  const plainPage = await chatWithPaste(plainContext);
  const boxOnPage = await boxOf(plainPage, ".box");
  const detailBoxesOnPage = await detailBoxesOf(plainPage);
  const pageWithout = await plainPage.screenshot();
  const boxWithout = await plainPage.screenshot({ clip: grown(boxOnPage, 1) });
  const closePage = await chatWithPaste(plainContext, true);
  const closeBoxOnPage = await boxOf(closePage, ".box");
  const closeDetailBoxes = await detailBoxesOf(closePage);
  const closeBoxWithout = await closePage.screenshot({ clip: grown(closeBoxOnPage, 1) });
  await plainContext.close();

  const extensionContext = await openChromium(true);
  try {
    const extensionId = await extensionIdOf(extensionContext);
    await extensionContext
      .pages()
      .find((page) => page.url().includes("welcome.html"))
      ?.close();

    const panelPage = await chatWithPaste(extensionContext);
    const session = await extensionContext.newCDPSession(panelPage);
    const boxes = await panelBoxesOf(session, "Boise", "34");
    const pageWithPanel = await panelPage.screenshot();
    // The panel alone: the page's own words hidden, so none shows at its rounded edges.
    await panelPage.evaluate(() => {
      document.body.style.visibility = "hidden";
    });
    const panelClip = boxes.panel;
    const panel = await panelPage.screenshot({ clip: panelClip });
    const sayLessOnPanel = within(boxes.sayLess, panelClip);
    await panelPage.mouse.click(
      boxes.sayLess.x + boxes.sayLess.width / 2,
      boxes.sayLess.y + boxes.sayLess.height / 2,
    );
    // A vaguer place can wrap the preview a line longer: find the box again before the click.
    const boxesAfterSayLess = await panelBoxesOf(session, "Boise", "34");
    // The panel keeps its place when it is drawn again, so the box is on the same panel.
    const keepOnPanel = within(boxesAfterSayLess.keep, panelClip);
    await panelPage.mouse.click(
      boxesAfterSayLess.keep.x + boxesAfterSayLess.keep.width / 2,
      boxesAfterSayLess.keep.y + boxesAfterSayLess.keep.height / 2,
    );
    await panelPage.mouse.move(0, 0);
    await panelPage.waitForTimeout(200);
    const adjustedBoxes = await panelBoxesOf(session, "Boise", "34");
    const panelAdjusted = await panelPage.screenshot({ clip: adjustedBoxes.panel });
    await session.detach();
    await panelPage.close();

    const changedPage = await chatWithPaste(extensionContext);
    await changedPage.keyboard.press("Enter");
    await changedPage.waitForFunction(
      () => document.getElementById("composer")?.textContent?.includes("Jane Doe") === true,
    );
    await changedPage.mouse.move(0, 0);
    await changedPage.waitForTimeout(200);
    const pageWith = await changedPage.screenshot();
    const boxWith = await changedPage.screenshot({
      clip: grown(await boxOf(changedPage, ".box"), 1),
    });
    await changedPage.close();

    const closeBoxWith = await changedBox(extensionContext, true);

    // Typing, not pasting: a picture after each word, once the live marks have caught up.
    const typingPage = await extensionContext.newPage();
    await typingPage.setViewportSize(CHAT_VIEWPORT);
    await typingPage.goto(DEMO_CHAT_ADDRESS, { waitUntil: "load" });
    await typingPage.click("#composer");
    await typingPage.mouse.move(0, 0);
    // The page around the box is left out, so the box sits on the stage as it grows.
    await typingPage.addStyleTag({
      content: `${CLOSE_UP_CSS} html, body, body * { background-color: transparent; }`,
    });
    await typingPage.evaluate(() => {
      for (const element of document.querySelectorAll<HTMLElement>(".box, .box *")) {
        element.style.removeProperty("background-color");
      }
    });
    const typingClip = {
      x: closeBoxOnPage.x - 1,
      y: closeBoxOnPage.y - 1 - BADGE_ROOM_PIXELS,
      width: closeBoxOnPage.width + 2,
      height: closeBoxOnPage.height + 2 + BADGE_ROOM_PIXELS,
    };
    const typingFrames: Buffer[] = [];
    for (const word of TYPED_TEXT.split(/(?<= )/)) {
      await typingPage.keyboard.type(word, { delay: 8 });
      await typingPage.waitForTimeout(320);
      typingFrames.push(await typingPage.screenshot({ clip: typingClip, omitBackground: true }));
    }
    await typingPage.close();

    const popup = await popupOnTheChat(extensionContext, extensionId);
    const popupPreview = await pictureOfPopup(popup);
    const popupHeightPixels = await popup.evaluate(() => document.body.scrollHeight);
    const autoButtonOnPopup = await boxOf(popup, '[data-mode="auto"]');
    await popup.click('[data-mode="auto"]');
    await popup.waitForFunction(
      () => document.querySelector('[data-mode="auto"]')?.getAttribute("aria-pressed") === "true",
    );
    const popupAuto = await pictureOfPopup(popup);
    await popup.click('[data-mode="preview"]');
    await popup.close();

    const welcomePage = await extensionContext.newPage();
    await welcomePage.setViewportSize({ width: 720, height: 560 });
    await welcomePage.goto(`chrome-extension://${extensionId}/welcome.html`);
    await welcomePage.waitForTimeout(300);
    const welcome = await welcomePage.screenshot();
    await welcomePage.close();

    return {
      pageWithout,
      pageWithPanel,
      pageWith,
      boxWithout,
      boxWith,
      closeUp: {
        boxWithout: closeBoxWithout,
        boxWith: closeBoxWith,
        boxOnPage: closeBoxOnPage,
        detailBoxesOnPage: closeDetailBoxes,
      },
      panel,
      panelAdjusted,
      popupPreview,
      popupAuto,
      welcome,
      boxOnPage,
      panelOnPage: boxes.panel,
      detailBoxesOnPage,
      sayLessOnPanel,
      keepOnPanel,
      fourRowsHeight: {
        asOpened: boxes.fourRowsHeight,
        adjusted: adjustedBoxes.fourRowsHeight,
      },
      popupSize: { width: POPUP_WIDTH_PIXELS, height: popupHeightPixels },
      autoButtonOnPopup,
      typingFrames,
      typingClip,
    };
  } finally {
    await extensionContext.close();
  }
}
