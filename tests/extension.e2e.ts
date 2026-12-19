/**
 * The extension end to end, as built in `dist/`, in Playwright's Chromium, on two stand-in chat
 * pages served at the real chat addresses (every other request is aborted, so no test reaches a
 * chat site):
 *
 * - at chatgpt.com, a rich editor on a contenteditable element that handles a paste itself and
 *   sends on Enter, as ProseMirror-based composers do;
 * - at claude.ai, a plain textarea that sends on Enter.
 *
 * A real clipboard paste (Ctrl+V) is used for pastes, and real key presses for typing. The panel
 * and the marks live in a closed shadow root, so the tests drive the panel by its keys (Enter for
 * its first button, Esc to cancel) and count the marks through the DevTools protocol.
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
<button id="send" aria-label="Send message">↑</button>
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
  document.getElementById("send").addEventListener("click", () => {
    window.sentMessages.push(composer.innerText);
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

/** A chat page that names the chat in its title, twice, and loads a recorder and a pixel. */
const TRACKED_CHAT_PAGE = `<!doctype html><html><head><title>Gemini</title></head><body>
<script>
  document.title = "Help with my son's ADHD";
  window.titleTheScriptsRead = document.title;
  setTimeout(() => {
    document.querySelector("title").textContent = "Second chat: my visa";
  }, 50);
</script>
<script src="https://www.clarity.ms/tag/abc123"></script>
<img src="https://www.facebook.com/tr?id=1&ev=PageView" alt="" />
<img src="https://cdn.example.org/picture.png" alt="" />
</body></html>`;

/** The pages served, by address. */
const PAGES: Readonly<Record<string, string>> = {
  "https://chatgpt.com/": RICH_CHAT_PAGE,
  "https://claude.ai/": PLAIN_CHAT_PAGE,
  "https://gemini.google.com/": TRACKED_CHAT_PAGE,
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

/** The messages a chat page has sent. */
async function sentMessages(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { sentMessages: string[] }).sentMessages);
}

/** How many marks Stand-In draws over the box now, read through its closed shadow root. */
async function markCount(page: Page): Promise<number> {
  const session = await context.newCDPSession(page);
  const { root } = (await session.send("DOM.getDocument", { depth: -1, pierce: true })) as {
    root: { attributes?: string[]; children?: unknown[]; shadowRoots?: unknown[] };
  };
  await session.detach();
  type Node = { attributes?: string[]; children?: Node[]; shadowRoots?: Node[] };
  const count = (node: Node): number => {
    const attributes = node.attributes ?? [];
    const isMark = attributes[attributes.indexOf("class") + 1] === "live-mark";
    const below = [...(node.children ?? []), ...(node.shadowRoots ?? [])];
    return (isMark ? 1 : 0) + below.reduce((total, child) => total + count(child), 0);
  };
  return count(root as Node);
}

/** Open a chat page and type into its composer, key by key. */
async function typeInto(address: string, text: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(address);
  await page.click("#composer");
  await page.keyboard.type(text);
  return page;
}

describe("Stand-In on typing", () => {
  const typed = "Write to my landlord. My email is maria.gonzalez@gmail.com";

  it("marks the details as they are typed", async () => {
    const page = await typeInto("https://chatgpt.com/", typed);
    await expect.poll(() => markCount(page)).toBeGreaterThan(0);
    await page.close();
  });

  it("holds a typed message on Enter, then sends it with the changes", async () => {
    const page = await typeInto("https://claude.ai/", typed);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    expect(await sentMessages(page)).toEqual([]);
    await page.keyboard.press("Enter");
    await expect
      .poll(() => sentMessages(page))
      .toEqual(["Write to my landlord. My email is jane.doe@example.com"]);
    await page.close();
  });

  it("holds a typed message on the send button, then clicks it again with the changes", async () => {
    const page = await typeInto("https://chatgpt.com/", typed);
    await page.click("#send");
    await page.waitForTimeout(200);
    expect(await sentMessages(page)).toEqual([]);
    await page.keyboard.press("Enter");
    await expect.poll(() => sentMessages(page)).toHaveLength(1);
    expect((await sentMessages(page))[0]).toContain("jane.doe@example.com");
    expect((await sentMessages(page))[0]).not.toContain("maria");
    await page.close();
  });

  it("lets a typed message with nothing personal go at once, and Esc keeps editing", async () => {
    const plain = await typeInto("https://claude.ai/", "Summarise this in three bullets.");
    await plain.keyboard.press("Enter");
    await expect.poll(() => sentMessages(plain)).toEqual(["Summarise this in three bullets."]);
    await plain.close();
    const held = await typeInto("https://claude.ai/", typed);
    await held.keyboard.press("Enter");
    await held.waitForTimeout(200);
    await held.keyboard.press("Escape");
    await held.waitForTimeout(200);
    expect(await sentMessages(held)).toEqual([]);
    expect(await composerText(held)).toBe(typed);
    await held.close();
  });
});

/** Click an element of Stand-In's closed shadow root, found by its class, through the DevTools protocol. */
async function clickInPanel(page: Page, className: string): Promise<void> {
  const session = await context.newCDPSession(page);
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

describe("the private list", () => {
  it("hides a word added on the settings page", async () => {
    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await options.fill("#new-term", "Zephyrine");
    await options.click('#add-term button[type="submit"]');
    await options.getByText("Saved.").waitFor();
    await expect.poll(() => options.locator("#my-terms li").count()).toBe(1);
    await options.close();
    const page = await typeInto("https://claude.ai/", "Ask Zephyrine about the rota.");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    expect(await sentMessages(page)).toEqual([]);
    await page.keyboard.press("Enter");
    await expect.poll(() => sentMessages(page)).toEqual(["Ask Alex about the rota."]);
    await page.close();
  });

  it("adds a word from the panel and hides it at once", async () => {
    const page = await typeInto(
      "https://claude.ai/",
      "My cat Bluebell is sick. Email me at maria.gonzalez@gmail.com",
    );
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    await clickInPanel(page, "link always");
    await page.keyboard.type("Bluebell");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    await page.keyboard.press("Enter");
    await expect.poll(() => sentMessages(page)).toHaveLength(1);
    const [sent] = await sentMessages(page);
    expect(sent).not.toContain("Bluebell");
    expect(sent).toContain("jane.doe@example.com");
    await page.close();
  });
});

describe("the right-click menu", () => {
  it("is made on install, with an item for every kind", async () => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    const ids = [
      "always-hide",
      "always-hide-name",
      "always-hide-health",
      "always-hide-workplace",
      "always-hide-place",
      "always-hide-other",
    ];
    await expect
      .poll(() =>
        worker.evaluate(async (itemIds) => {
          const found = await Promise.all(
            itemIds.map((id) =>
              chrome.contextMenus.update(id, {}).then(
                () => true,
                () => false,
              ),
            ),
          );
          return found.every(Boolean);
        }, ids),
      )
      .toBe(true);
  });
});

describe("trackers on chat sites", () => {
  it("keeps the chat out of the tab title, and gives it back when the setting is off", async () => {
    const page = await context.newPage();
    await page.goto("https://gemini.google.com/");
    await page.waitForTimeout(200);
    expect(await page.title()).toBe("Gemini");
    expect(
      await page.evaluate(
        () => (window as unknown as { titleTheScriptsRead: string }).titleTheScriptsRead,
      ),
    ).toBe("Gemini");
    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await options.uncheck("#plain-tab-titles");
    await options.getByText("Saved.").waitFor();
    await expect.poll(() => page.title()).toBe("Second chat: my visa");
    await options.check("#plain-tab-titles");
    await expect.poll(() => page.title()).toBe("Gemini");
    await options.close();
    await page.close();
  });

  it("blocks session recorders and ad pixels on chat sites, and nothing else", async () => {
    const page = await context.newPage();
    const failures: Record<string, string> = {};
    page.on("requestfailed", (request) => {
      failures[new URL(request.url()).host] = request.failure()?.errorText ?? "";
    });
    await page.goto("https://gemini.google.com/");
    await expect.poll(() => Object.keys(failures).length).toBe(3);
    expect(failures["www.clarity.ms"]).toBe("net::ERR_BLOCKED_BY_CLIENT");
    expect(failures["www.facebook.com"]).toBe("net::ERR_BLOCKED_BY_CLIENT");
    expect(failures["cdn.example.org"]).not.toBe("net::ERR_BLOCKED_BY_CLIENT");
    await page.close();
  });
});
