/**
 * Installs the title guard on a document: locks `document.title` as non-configurable so page
 * scripts cannot strip or redefine the guard, watches `<head>` for direct `<title>` edits, and
 * accepts a single pre-script greeting over cached native event primitives.
 */
import { plainTitleFor } from "../core/chat-trackers.ts";
import {
  TITLE_GUARD_GREETING,
  TITLE_GUARD_READY,
  type TitleGuardSignal,
} from "../core/title-guard-signal.ts";

/** Native `EventTarget.prototype.addEventListener`, cached before page scripts run. */
const addListener = EventTarget.prototype.addEventListener;

/** Native `EventTarget.prototype.removeEventListener`, cached before page scripts run. */
const removeListener = EventTarget.prototype.removeEventListener;

/** Native `EventTarget.prototype.dispatchEvent`, cached before page scripts run. */
const dispatch = EventTarget.prototype.dispatchEvent;

/** Native `CustomEvent` constructor, cached before page scripts run. */
const CustomEventKind = CustomEvent;

/** Minimum length required for the agreed per-page channel name. */
const MINIMUM_CHANNEL_LENGTH = 16;

/** Find the native `title` descriptor on `targetDocument`'s prototype chain. */
function findNativeTitleDescriptor(targetDocument: Document): PropertyDescriptor | undefined {
  let prototype: object | null = Object.getPrototypeOf(targetDocument);
  while (prototype !== null) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, "title");
    if (descriptor !== undefined) return descriptor;
    prototype = Object.getPrototypeOf(prototype);
  }
  return Object.getOwnPropertyDescriptor(Document.prototype, "title");
}

/**
 * Lock `targetDocument.title` to the plain site title for `hostName` until the content script
 * sends `"off"` over an agreed pre-script channel.
 */
export function installTitleGuard(targetDocument: Document, hostName: string): void {
  const plainTitle = plainTitleFor(hostName);
  const nativeTitle = findNativeTitleDescriptor(targetDocument);

  let isGuarding = true;
  let hasChannel = false;

  /** Write the tab's title past the guard. */
  function writeTitle(title: string): void {
    nativeTitle?.set?.call(targetDocument, title);
  }

  /** Read the tab's title past the guard. */
  function readTitle(): string {
    return String(nativeTitle?.get?.call(targetDocument) ?? "");
  }

  let titleThePageWants = readTitle();

  /** Put the plain title back if the page changed it, keeping what the page wanted. */
  function keepPlain(): void {
    if (!isGuarding) return;
    const shown = readTitle();
    if (shown === plainTitle) return;
    if (shown !== "") titleThePageWants = shown;
    writeTitle(plainTitle);
  }

  Object.defineProperty(targetDocument, "title", {
    configurable: false,
    get(): string {
      return isGuarding ? plainTitle : readTitle();
    },
    set(title: unknown): void {
      if (isGuarding) {
        titleThePageWants = String(title);
        writeTitle(plainTitle);
      } else {
        writeTitle(String(title));
      }
    },
  });

  /** Watches the head for a title written straight into the page. */
  const headObserver = new MutationObserver(keepPlain);

  /** Watch the head once there is one; until then, watch for it. */
  function watchTheHead(): void {
    if (targetDocument.head) {
      headObserver.observe(targetDocument.head, {
        subtree: true,
        childList: true,
        characterData: true,
      });
      keepPlain();
      return;
    }
    const rootObserver = new MutationObserver(() => {
      if (!targetDocument.head) return;
      rootObserver.disconnect();
      watchTheHead();
    });
    rootObserver.observe(targetDocument.documentElement ?? targetDocument, {
      childList: true,
      subtree: true,
    });
  }

  /** Guard the title or stop, as the content script says. */
  function followSignal(event: Event): void {
    const signal = (event as CustomEvent<TitleGuardSignal>).detail;
    if (signal === "off" && isGuarding) {
      isGuarding = false;
      writeTitle(titleThePageWants);
    } else if (signal === "on" && !isGuarding) {
      isGuarding = true;
      titleThePageWants = readTitle();
      writeTitle(plainTitle);
    }
  }

  /** Accept one pre-script greeting carrying a high-entropy channel name. */
  function onGreeting(event: Event): void {
    const detail: unknown = (event as CustomEvent<unknown>).detail;
    if (
      hasChannel ||
      targetDocument.scripts.length !== 0 ||
      typeof detail !== "string" ||
      detail.length < MINIMUM_CHANNEL_LENGTH
    ) {
      return;
    }
    hasChannel = true;
    event.preventDefault();
    event.stopImmediatePropagation();
    removeListener.call(targetDocument, TITLE_GUARD_GREETING, onGreeting, true);
    addListener.call(
      targetDocument,
      detail,
      (signalEvent: Event) => {
        signalEvent.stopImmediatePropagation();
        followSignal(signalEvent);
      },
      true,
    );
  }

  addListener.call(targetDocument, TITLE_GUARD_GREETING, onGreeting, true);
  dispatch.call(targetDocument, new CustomEventKind(TITLE_GUARD_READY));
  watchTheHead();
}
