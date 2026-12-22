/**
 * A chat site that changes its layout, with the built extension: a send button without a label, a
 * message box in an open shadow root, a box drawn again while the panel is open, an editor that
 * ignores what is put in, and a page with no box at all, which the popup has to be told of.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type BrowserContext, chromium, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { CHAT_CHECK_QUESTION } from "../src/core/chat-check.ts";

const BUILT_EXTENSION_FOLDER = join(import.meta.dirname, "..", "dist");

/** A send handler shared by the pages: what was sent is kept where the test can read it. */
const SENDS = `window.sentMessages = [];
const send = (box) => window.sentMessages.push(box.value ?? box.innerText);`;

const PAGES: Readonly<Record<string, string>> = {
  "/unlabelled": `<main><div><textarea id="composer"></textarea>
    <button id="first"><svg width="9" height="9"></svg></button>
    <button id="last"><svg width="9" height="9"></svg></button></div></main>
    <script>${SENDS} document.getElementById("last").onclick = () => send(composer);</script>`,
  "/shadow": `<chat-box id="host"></chat-box><script>${SENDS}
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = '<textarea rows="5" cols="60"></textarea>';
    const box = root.querySelector("textarea");
    box.addEventListener("keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); send(box); }
    });</script>`,
  "/redrawn": `<div id="place"><textarea id="composer"></textarea></div><script>
    window.redraw = () => { place.innerHTML = '<textarea id="composer"></textarea>'; };</script>`,
  "/stubborn": `<div id="composer" contenteditable="true" style="min-height:60px"></div><script>
    for (const name of ["paste", "beforeinput"]) {
      composer.addEventListener(name, (event) => event.preventDefault());
    }</script>`,
  "/files": `<div id="composer" contenteditable="true" style="min-height:60px"></div><p id="file"></p>
    <script>composer.addEventListener("paste", (event) => {
      event.preventDefault();
      file.textContent = event.clipboardData.getData("text/plain");
    });</script>`,
  "/no-box": "<h1>Pricing</h1>",
};

const PERSONAL_TEXT = "I'm Sarah Lee. Email sarah.lee@gmail.com.";

let context: BrowserContext;

beforeAll(async () => {
  context = await chromium.launchPersistentContext(
    mkdtempSync(join(tmpdir(), "stand-in-layout-")),
    {
      channel: "chromium",
      permissions: ["clipboard-read", "clipboard-write"],
      args: [
        `--disable-extensions-except=${BUILT_EXTENSION_FOLDER}`,
        `--load-extension=${BUILT_EXTENSION_FOLDER}`,
      ],
    },
  );
  await context.route("https://**/*", async (route) => {
    const { pathname } = new URL(route.request().url());
    const body = PAGES[pathname];
    if (body === undefined) await route.abort();
    else await route.fulfill({ contentType: "text/html", body: `<!doctype html><body>${body}` });
  });
  if (context.serviceWorkers().length === 0) await context.waitForEvent("serviceworker");
});

afterAll(async () => {
  await context?.close();
});

/** Open one of the pages at a chat's address. */
async function open(path: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`https://claude.ai${path}`);
  return page;
}

/** Paste the personal text, or another, where the focus is, and wait for the panel to hold it. */
async function paste(page: Page, pasted = PERSONAL_TEXT): Promise<void> {
  await page.evaluate((text) => navigator.clipboard.writeText(text), pasted);
  await page.keyboard.press("ControlOrMeta+V");
  await page.waitForTimeout(200);
}

/** The messages a page has sent. */
function sentMessages(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { sentMessages: string[] }).sentMessages);
}

/** Every word in the page, Stand-In's closed shadow root included. */
async function everyWord(page: Page): Promise<string> {
  const session = await context.newCDPSession(page);
  const { root } = await session.send("DOM.getDocument", { depth: -1, pierce: true });
  await session.detach();
  type Node = { nodeValue: string; children?: Node[]; shadowRoots?: Node[] };
  const wordsOf = (node: Node): string =>
    [node.nodeValue, ...[...(node.children ?? []), ...(node.shadowRoots ?? [])].map(wordsOf)].join(
      " ",
    );
  return wordsOf(root as Node);
}

/** What the tab in front answers the popup. */
async function answerToThePopup(): Promise<unknown> {
  return context.serviceWorkers()[0]?.evaluate(async (question) => {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    return chrome.tabs.sendMessage(tab?.id ?? -1, question);
  }, CHAT_CHECK_QUESTION);
}

describe("a chat that changed its layout", () => {
  it("still has a typed message held when its send button has no label", async () => {
    const page = await open("/unlabelled");
    await page.click("#composer");
    await page.keyboard.type(PERSONAL_TEXT);
    await page.click("#first");
    await page.click("#last");
    await page.waitForTimeout(200);
    expect(await sentMessages(page)).toEqual([]);
    await page.keyboard.press("Enter");
    await expect
      .poll(() => sentMessages(page))
      .toEqual(["I'm Jane Doe. Email jane.doe@example.com."]);
    await page.close();
  });

  it("is checked when its box is in an open shadow root", async () => {
    const page = await open("/shadow");
    await page.click("#host");
    await paste(page);
    expect(await answerToThePopup()).toEqual({ hasMessageBox: true });
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    await page.keyboard.press("Enter");
    await expect
      .poll(() => sentMessages(page))
      .toEqual(["I'm Jane Doe. Email jane.doe@example.com."]);
    await page.close();
  });

  it("gets the paste in the new box when it draws the box again under the panel", async () => {
    const page = await open("/redrawn");
    await page.click("#composer");
    await paste(page);
    await page.evaluate(() => (window as unknown as { redraw: () => void }).redraw());
    await page.keyboard.press("Enter");
    await expect.poll(() => page.inputValue("#composer")).toContain("Jane Doe");
    await page.close();
  });

  it("does not fail in silence when its editor ignores the paste", async () => {
    const page = await open("/stubborn");
    await page.click("#composer");
    await paste(page);
    await page.keyboard.press("Enter");
    await expect.poll(() => everyWord(page)).toContain("The chat did not take the paste.");
    await page.close();
  });

  it("says nothing of a long paste the site made a file of", async () => {
    const page = await open("/files");
    await page.click("#composer");
    await paste(page, `${PERSONAL_TEXT}\n${"The meeting went on for a while.\n".repeat(60)}`);
    await page.keyboard.press("Enter");
    await expect.poll(() => page.innerText("#file")).toContain("Jane Doe");
    await page.waitForTimeout(500);
    expect(await everyWord(page)).not.toContain("The chat did not take the paste.");
    await page.close();
  });

  it("tells the popup when there is no message box", async () => {
    const page = await open("/no-box");
    expect(await answerToThePopup()).toEqual({ hasMessageBox: false });
    await page.close();
  });
});
