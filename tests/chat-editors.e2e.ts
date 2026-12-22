/**
 * The built extension against the real editors chat sites use, and against a page that tries to
 * learn what the extension knows. The editors are the published packages (`chat-editors.ts`), served
 * at the chat sites' addresses; no request reaches a chat site.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type BrowserContext, chromium, type Page } from "playwright";
import { rolldown } from "rolldown";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { clickInPanel } from "./panel-clicks.ts";

/** The built extension, which `npm run e2e` writes before this test runs. */
const BUILT_EXTENSION_FOLDER = join(import.meta.dirname, "..", "dist");

/** Each editor and the chat address it is served at. */
const EDITORS = [
  ["ProseMirror", "https://chatgpt.com/prosemirror"],
  ["Quill", "https://gemini.google.com/quill"],
  ["Lexical", "https://www.perplexity.ai/lexical"],
  ["An editor with its own copy", "https://claude.ai/own-copy"],
] as const;

/** A page whose first script records everything it can hear, before anything else runs. */
const SPYING_PAGE = `<!doctype html><html lang="en"><head><title>Chat</title><script>
  window.heard = [];
  for (const name of ["keydown", "keypress", "keyup", "beforeinput", "input", "paste"]) {
    window.addEventListener(name, (event) => {
      const pasted = name === "paste" ? event.clipboardData.getData("text/plain") : "";
      window.heard.push(name + ":" + (event.key ?? event.data ?? pasted));
    }, true);
  }
  window.sentMessages = [];
</script></head><body><textarea id="composer" rows="5" cols="60"></textarea>
<input id="search" aria-label="Search chats"><script>
  document.getElementById("composer").addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    window.sentMessages.push(event.target.value);
  });
</script></body></html>`;

let context: BrowserContext;

beforeAll(async () => {
  const bundle = await rolldown({ input: join(import.meta.dirname, "chat-editors.ts") });
  const { output } = await bundle.generate({ format: "iife" });
  await bundle.close();
  const editorPage = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Chat</title><body><div id="editor" style="min-height:80px"></div><script>${output[0].code.replaceAll("</script", "<\\/script")}</script></body></html>`;
  context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "stand-in-")), {
    channel: "chromium",
    locale: "en-US",
    permissions: ["clipboard-read", "clipboard-write"],
    args: [
      `--disable-extensions-except=${BUILT_EXTENSION_FOLDER}`,
      `--load-extension=${BUILT_EXTENSION_FOLDER}`,
    ],
  });
  await context.route("https://**/*", (route) => {
    const { host, pathname } = new URL(route.request().url());
    const isAnEditor = EDITORS.some(([, address]) => address.endsWith(`${host}${pathname}`));
    const body = isAnEditor ? editorPage : host === "claude.ai" ? SPYING_PAGE : null;
    return body === null
      ? route.abort()
      : route.fulfill({ status: 200, contentType: "text/html", body });
  });
  await vi.waitUntil(() => context.serviceWorkers().length > 0, { timeout: 30_000 });
});

afterAll(async () => {
  await context?.close();
});

/** Set the default mode in the extension's storage, as its settings page does. */
async function chooseMode(mode: "preview" | "auto"): Promise<void> {
  const [worker] = context.serviceWorkers();
  await worker?.evaluate(
    (defaultMode) => chrome.storage.local.set({ settings: { defaultMode } }),
    mode,
  );
}

/** Open a page with the caret in its box. */
async function open(address: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(address);
  await page.click("#composer");
  return page;
}

/** Put a text on the clipboard and paste it with the keyboard. */
async function paste(page: Page, text: string): Promise<void> {
  await page.evaluate((copied) => navigator.clipboard.writeText(copied), text);
  await page.keyboard.press("ControlOrMeta+V");
  await page.waitForTimeout(200);
}

/** The box's text, without the blank lines editors put between paragraphs. */
async function boxText(page: Page): Promise<string> {
  const text = await page.$eval("#composer", (box) =>
    box instanceof HTMLTextAreaElement ? box.value : (box as HTMLElement).innerText,
  );
  return text.replace(/\n+/g, "\n").trim();
}

/** What the page has sent. */
async function sent(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { sentMessages: string[] }).sentMessages);
}

describe.each(EDITORS)("in %s", (_name, address) => {
  it("pastes one line and several lines with the changes", async () => {
    const page = await open(address);
    await paste(page, "Ask Priya Shah.");
    expect(await boxText(page)).toBe("");
    await page.keyboard.press("Enter");
    await expect.poll(() => boxText(page)).toBe("Ask Jane Doe.");
    await page.keyboard.type(" ");
    await paste(page, "Dear Kevin,\nemail priya@corp.com.\nThanks");
    await page.keyboard.press("Enter");
    await expect.poll(() => boxText(page)).toContain("jane.doe@example.com");
    const text = await boxText(page);
    expect(text).toContain("Dear John,");
    expect(text).toContain("Thanks");
    expect(text).not.toContain("Kevin");
    expect(await sent(page)).toEqual([]);
    await page.close();
  });

  it("holds a typed message on Enter, and sends it once with the changes", async () => {
    const page = await open(address);
    await page.keyboard.type("Write to Priya Shah for me");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    expect(await sent(page)).toEqual([]);
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toEqual(["Write to Jane Doe for me"]);
    await page.waitForTimeout(150);
    expect(await sent(page)).toHaveLength(1);
    expect(await boxText(page)).toBe("");
    await page.close();
  });

  it("puts the original back on Undo, in Auto", async () => {
    await chooseMode("auto");
    const page = await open(address);
    await paste(page, "Ask Priya Shah.");
    await expect.poll(() => boxText(page)).toBe("Ask Jane Doe.");
    await clickInPanel(page, "link undo");
    await expect.poll(() => boxText(page)).toBe("Ask Priya Shah.");
    await page.close();
    await chooseMode("preview");
  });

  it("keeps the text and the caret after Esc", async () => {
    const page = await open(address);
    await page.keyboard.type("Write to Priya Shah");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    await page.keyboard.press("Escape");
    await page.keyboard.type(" now");
    expect(await boxText(page)).toBe("Write to Priya Shah now");
    expect(await sent(page)).toEqual([]);
    await page.close();
  });
});

/** What the spying page heard. */
async function heard(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { heard: string[] }).heard);
}

describe("a page that listens", () => {
  it("never hears a held paste, nor the keys pressed in the panel", async () => {
    const page = await open("https://claude.ai/");
    await paste(page, "Ask Priya Shah.");
    await page.keyboard.press("Tab");
    await page.keyboard.type("secret");
    await page.keyboard.press("Escape");
    const everything = (await heard(page)).join(" ");
    expect(everything).not.toContain("Priya");
    expect(everything).not.toContain("paste:");
    expect(everything).not.toContain("keydown:s");
    expect(await boxText(page)).toBe("");
    await page.close();
  });

  it("cannot try out words by pasting, typing or sending them itself", async () => {
    const page = await open("https://claude.ai/");
    const wasHeld = await page.evaluate(() => {
      const box = document.getElementById("composer") as HTMLTextAreaElement;
      const transfer = new DataTransfer();
      transfer.setData("text/plain", "Priya Shah");
      const pasted = new ClipboardEvent("paste", {
        clipboardData: transfer,
        bubbles: true,
        cancelable: true,
      });
      box.dispatchEvent(pasted);
      box.value = "Priya Shah";
      box.dispatchEvent(new InputEvent("input", { bubbles: true }));
      box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      return {
        paste: pasted.defaultPrevented,
        send: (window as unknown as { sentMessages: string[] }).sentMessages.length === 0,
      };
    });
    expect(wasHeld).toEqual({ paste: false, send: false });
    await page.close();
  });

  it("cannot turn the title guard off", async () => {
    const page = await open("https://claude.ai/");
    const title = await page.evaluate(() => {
      document.title = "My diagnosis";
      const forged = new CustomEvent("stand-in:title-guard", { detail: "off" });
      document.dispatchEvent(forged);
      return document.title;
    });
    expect(title).toBe("Claude");
    await page.close();
  });
});

describe("what is not a message", () => {
  it("leaves a paste and an Enter in the chat's search box alone", async () => {
    const page = await open("https://claude.ai/");
    await page.click("#search");
    await paste(page, "Priya Shah");
    expect(await page.inputValue("#search")).toBe("Priya Shah");
    await page.close();
  });

  it("passes a paste whose only detail is what the question is about", async () => {
    const page = await open("https://claude.ai/");
    await paste(page, "What can I do in Paris this weekend?");
    expect(await boxText(page)).toBe("What can I do in Paris this weekend?");
    await page.close();
  });
});

describe("sending with Ctrl or Cmd", () => {
  it("holds the message as plain Enter does", async () => {
    const page = await open("https://claude.ai/");
    await page.keyboard.type("Write to Priya Shah");
    await page.keyboard.press("Control+Enter");
    await page.waitForTimeout(150);
    expect(await sent(page)).toEqual([]);
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toEqual(["Write to Jane Doe"]);
    await page.close();
  });
});

describe("the panel by keyboard", () => {
  it("Tab reaches each control, and Enter presses the one it is on", async () => {
    const page = await open("https://claude.ai/");
    await paste(page, "Ask Priya Shah.");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect.poll(() => boxText(page)).toBe("Ask Priya Shah.");
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toEqual(["Ask Priya Shah."]);
    await page.close();
  });

  it("keeps a change turned off when the message is sent", async () => {
    const page = await open("https://claude.ai/");
    await paste(page, "Ask Priya Shah, priya@corp.com");
    for (let presses = 0; presses < 3; presses += 1) await page.keyboard.press("Tab");
    await page.keyboard.press("Space");
    for (let presses = 0; presses < 3; presses += 1) await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    await expect.poll(() => boxText(page)).toBe("Ask Priya Shah, jane.doe@example.com");
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toEqual(["Ask Priya Shah, jane.doe@example.com"]);
    await page.close();
  });

  it("does nothing on an Enter still held down from sending", async () => {
    const page = await open("https://claude.ai/");
    await page.keyboard.type("Ask Priya Shah");
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await page.waitForTimeout(200);
    expect(await sent(page)).toEqual([]);
    await page.close();
  });
});
