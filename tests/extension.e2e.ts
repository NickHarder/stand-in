/**
 * The extension end to end, as built in `dist/`, in Playwright's Chromium, on two stand-in chat
 * pages served at the real chat addresses (every other request is aborted, so no test reaches a
 * chat site):
 *
 * - at chatgpt.com, a rich editor on a contenteditable element that handles a paste itself and
 *   sends on Enter, as ProseMirror-based composers do;
 * - at claude.ai, a plain textarea that sends on Enter.
 *
 * A real clipboard paste (Ctrl+V) is used throughout. The preview panel lives in a closed shadow
 * root, so the tests drive it by its keys: Enter pastes the changed text, Esc cancels.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type BrowserContext, chromium, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** The built extension, which `npm run e2e` writes before this test runs. */
const BUILT_EXTENSION_FOLDER = join(import.meta.dirname, "..", "dist");

/** A rich editor that, like ProseMirror, takes a paste itself and sends on Enter. */
const RICH_CHAT_PAGE = `<!doctype html><html><body>
<div id="composer" contenteditable="true" style="min-height:80px;border:1px solid #ccc"></div>
<script>
  window.sentMessages = [];
  const composer = document.getElementById("composer");
  composer.addEventListener("paste", (event) => {
    event.preventDefault();
    const text = event.clipboardData.getData("text/plain");
    document.execCommand("insertText", false, text);
  });
  composer.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      window.sentMessages.push(composer.innerText);
    }
  });
</script></body></html>`;

/** A plain textarea that sends on Enter. */
const PLAIN_CHAT_PAGE = `<!doctype html><html><body>
<textarea id="composer" rows="6" cols="60"></textarea>
<script>
  window.sentMessages = [];
  const composer = document.getElementById("composer");
  composer.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      window.sentMessages.push(composer.value);
    }
  });
</script></body></html>`;

/** The pages served, by address. */
const PAGES: Readonly<Record<string, string>> = {
  "https://chatgpt.com/": RICH_CHAT_PAGE,
  "https://claude.ai/": PLAIN_CHAT_PAGE,
};

/** A paste with a name, an age, a school, a year and an email in it. */
const PERSONAL_TEXT =
  "Hi, I'm Sarah Lee, a law student at the University of Michigan graduating in 2028. Email sarah.lee@gmail.com.";

let context: BrowserContext;
let extensionId: string;

beforeAll(async () => {
  const profileFolder = mkdtempSync(join(tmpdir(), "stand-in-e2e-"));
  context = await chromium.launchPersistentContext(profileFolder, {
    channel: "chromium",
    locale: "en-US",
    permissions: ["clipboard-read", "clipboard-write"],
    args: [
      `--disable-extensions-except=${BUILT_EXTENSION_FOLDER}`,
      `--load-extension=${BUILT_EXTENSION_FOLDER}`,
    ],
  });
  await context.route("**/*", async (route) => {
    const address = route.request().url();
    const html = PAGES[address];
    if (html) {
      await route.fulfill({ status: 200, contentType: "text/html", body: html });
    } else if (address.startsWith("chrome-extension://")) {
      await route.continue();
    } else {
      await route.abort();
    }
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  extensionId = new URL(worker.url()).host;
  for (const page of context.pages()) {
    if (page.url().includes("welcome.html")) await page.close();
  }
});

afterAll(async () => {
  await context?.close();
});

/** Open a chat page, put text on the clipboard and paste it into the composer. */
async function pasteInto(address: string, text: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(address);
  await page.evaluate(async (clipboardText) => navigator.clipboard.writeText(clipboardText), text);
  await page.click("#composer");
  await page.keyboard.press("ControlOrMeta+V");
  return page;
}

/** The composer's text, whichever kind it is. */
async function composerText(page: Page): Promise<string> {
  return page.$eval("#composer", (element) =>
    element instanceof HTMLTextAreaElement ? element.value : (element as HTMLElement).innerText,
  );
}

/** Set the default paste mode through the settings page, as a person would. */
async function chooseDefaultMode(mode: "off" | "preview" | "auto"): Promise<void> {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);
  await page.check(`input[name="mode"][value="${mode}"]`);
  await page.getByText("Saved.").waitFor();
  await page.close();
}

describe("Stand-In on the chat pages", () => {
  it("holds a paste in a rich editor, and Enter pastes the changed text without sending", async () => {
    const page = await pasteInto("https://chatgpt.com/", PERSONAL_TEXT);
    await page.waitForTimeout(200);
    expect(await composerText(page)).toBe("");
    await page.keyboard.press("Enter");
    await expect.poll(() => composerText(page)).toContain("Jane Doe");
    const text = await composerText(page);
    expect(text).not.toContain("Sarah");
    expect(text).not.toContain("Michigan");
    expect(text).toContain("jane.doe@example.com");
    expect(text).toContain("the late 2020s");
    expect(
      await page.evaluate(() => (window as unknown as { sentMessages: string[] }).sentMessages),
    ).toEqual([]);
    await page.close();
  });

  it("puts nothing in when the panel is cancelled with Esc", async () => {
    const page = await pasteInto("https://chatgpt.com/", PERSONAL_TEXT);
    await page.waitForTimeout(200);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    expect(await composerText(page)).toBe("");
    await page.close();
  });

  it("works in a plain textarea", async () => {
    const page = await pasteInto("https://claude.ai/", PERSONAL_TEXT);
    await page.waitForTimeout(200);
    expect(await composerText(page)).toBe("");
    await page.keyboard.press("Enter");
    await expect.poll(() => composerText(page)).toContain("Jane Doe");
    expect(await composerText(page)).toBe(
      "Hi, I'm Jane Doe, a law student at a top law school graduating in the late 2020s. Email jane.doe@example.com.",
    );
    await page.close();
  });

  it("lets a paste with nothing personal through untouched", async () => {
    const page = await pasteInto(
      "https://claude.ai/",
      "Summarise the attached report in three bullets.",
    );
    await expect
      .poll(() => composerText(page))
      .toBe("Summarise the attached report in three bullets.");
    await page.close();
  });

  it("puts the changed text in at once in Auto, and leaves pastes alone when Off", async () => {
    await chooseDefaultMode("auto");
    const autoPage = await pasteInto("https://claude.ai/", PERSONAL_TEXT);
    await expect.poll(() => composerText(autoPage)).toContain("Jane Doe");
    await autoPage.close();
    await chooseDefaultMode("off");
    const offPage = await pasteInto("https://claude.ai/", PERSONAL_TEXT);
    await expect.poll(() => composerText(offPage)).toBe(PERSONAL_TEXT);
    await offPage.close();
    await chooseDefaultMode("preview");
  });
});
