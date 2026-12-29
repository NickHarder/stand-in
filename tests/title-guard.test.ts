// @vitest-environment happy-dom
/**
 * The title guard locks `document.title` so a hostile page script cannot remove the guard,
 * refuses greetings after scripts exist or with weak channel names, handles either startup order
 * with the content script, and keeps working if the page tampers with `Document.prototype`.
 */
import { afterEach, describe, expect, it } from "vitest";

import { TITLE_GUARD_GREETING, TITLE_GUARD_READY } from "../src/core/title-guard-signal.ts";
import { installTitleGuard } from "../src/page/title-guard-install.ts";

/** Original `Document.prototype.addEventListener`, restored after tampering tests. */
const ORIGINAL_DOCUMENT_ADD_LISTENER = Document.prototype.addEventListener;

/** Original `EventTarget.prototype.dispatchEvent`, used by tests to simulate the content script. */
const NATIVE_DISPATCH = EventTarget.prototype.dispatchEvent;

/** Create a clean HTML document with no scripts yet. */
function freshDocument(): Document {
  return document.implementation.createHTMLDocument("");
}

/** Send a greeting event on a document and report whether the guard claimed it. */
function sendGreeting(targetDocument: Document, detail: unknown): boolean {
  const greeting = new CustomEvent(TITLE_GUARD_GREETING, { detail, cancelable: true });
  return !NATIVE_DISPATCH.call(targetDocument, greeting);
}

/** Send an on/off signal on an agreed channel name. */
function sendSignal(targetDocument: Document, channel: string, signal: "on" | "off"): void {
  NATIVE_DISPATCH.call(targetDocument, new CustomEvent(channel, { detail: signal }));
}

afterEach(() => {
  Document.prototype.addEventListener = ORIGINAL_DOCUMENT_ADD_LISTENER;
});

describe("the title guard", () => {
  it("locks document.title as non-configurable so page scripts cannot delete or redefine it", () => {
    const doc = freshDocument();
    installTitleGuard(doc, "gemini.google.com");

    doc.title = "Help with my medical diagnosis";
    expect(doc.title).toBe("Gemini");

    const descriptor = Object.getOwnPropertyDescriptor(doc, "title");
    expect(descriptor?.configurable).toBe(false);

    expect(() => {
      delete (doc as { title?: string }).title;
    }).toThrow(TypeError);

    expect(() => {
      Object.defineProperty(doc, "title", { value: "leaked" });
    }).toThrow(TypeError);

    expect(doc.title).toBe("Gemini");
  });

  it("rejects greetings dispatched after a page script exists", () => {
    const doc = freshDocument();
    installTitleGuard(doc, "chatgpt.com");
    doc.title = "Confidential contract review";

    const script = doc.createElement("script");
    doc.head.append(script);
    expect(doc.scripts.length).toBeGreaterThan(0);

    const attackerChannel = "attacker-channel-0123456789abcdef";
    expect(sendGreeting(doc, attackerChannel)).toBe(false);

    sendSignal(doc, attackerChannel, "off");
    expect(doc.title).toBe("ChatGPT");
  });

  it("rejects greetings with short or non-string channel names", () => {
    const doc = freshDocument();
    installTitleGuard(doc, "claude.ai");
    doc.title = "Private HR complaint";

    expect(sendGreeting(doc, "too-short")).toBe(false);
    sendSignal(doc, "too-short", "off");
    expect(doc.title).toBe("Claude");

    expect(sendGreeting(doc, 1234567890123456)).toBe(false);
    sendSignal(doc, "1234567890123456", "off");
    expect(doc.title).toBe("Claude");

    expect(sendGreeting(doc, null)).toBe(false);
    sendSignal(doc, "null", "off");
    expect(doc.title).toBe("Claude");
  });

  it("accepts a pre-script greeting when the guard installs first and toggles on and off", () => {
    const doc = freshDocument();
    const channel = "channel-guard-first-0123456789";

    installTitleGuard(doc, "gemini.google.com");
    expect(sendGreeting(doc, channel)).toBe(true);

    doc.title = "Help with my son's ADHD";
    expect(doc.title).toBe("Gemini");

    sendSignal(doc, channel, "off");
    expect(doc.title).toBe("Help with my son's ADHD");

    sendSignal(doc, channel, "on");
    expect(doc.title).toBe("Gemini");

    // A second greeting cannot hijack the channel once established.
    const secondChannel = "second-channel-0123456789abcdef";
    expect(sendGreeting(doc, secondChannel)).toBe(false);
    sendSignal(doc, secondChannel, "off");
    expect(doc.title).toBe("Gemini");
  });

  it("accepts a pre-script greeting when the content script runs first using TITLE_GUARD_READY", () => {
    const doc = freshDocument();
    const channel = "channel-content-first-0123456789";
    let readyCount = 0;

    // Content script runs before installTitleGuard: initial greeting is not yet claimed.
    expect(sendGreeting(doc, channel)).toBe(false);

    const onReady = (): void => {
      if (doc.scripts.length !== 0) return;
      readyCount += 1;
      if (sendGreeting(doc, channel)) {
        doc.removeEventListener(TITLE_GUARD_READY, onReady, true);
      }
    };
    doc.addEventListener(TITLE_GUARD_READY, onReady, true);

    installTitleGuard(doc, "chatgpt.com");
    expect(readyCount).toBe(1);

    doc.title = "Private salary negotiation";
    expect(doc.title).toBe("ChatGPT");

    sendSignal(doc, channel, "off");
    expect(doc.title).toBe("Private salary negotiation");

    sendSignal(doc, channel, "on");
    expect(doc.title).toBe("ChatGPT");
  });

  it("survives post-startup tampering with Document.prototype.addEventListener", () => {
    const doc = freshDocument();
    const channel = "channel-tamper-proof-0123456789";
    const tamperedCalls: string[] = [];

    Document.prototype.addEventListener = function tamperedAddEventListener(type: string): void {
      tamperedCalls.push(type);
      throw new Error("Tampered Document.prototype.addEventListener should not be used");
    };

    installTitleGuard(doc, "claude.ai");
    expect(sendGreeting(doc, channel)).toBe(true);
    expect(tamperedCalls).toEqual([]);

    doc.title = "Confidential merger memo";
    expect(doc.title).toBe("Claude");

    sendSignal(doc, channel, "off");
    expect(doc.title).toBe("Confidential merger memo");

    sendSignal(doc, channel, "on");
    expect(doc.title).toBe("Claude");
  });
});
