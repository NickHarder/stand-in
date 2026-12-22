/**
 * The title guard, run in the chat page's own world before its scripts: the tab shows only the
 * site's name, whatever the page sets, so a script on the page that reads the title (an ad pixel,
 * an analytics tag) learns nothing of what the chat is about. The title the page wanted is kept
 * here alone, and put back when the setting is turned off.
 *
 * It reads nothing else and sends nothing anywhere.
 */
import { plainTitleFor } from "./core/chat-trackers.ts";
import { TITLE_GUARD_GREETING, type TitleGuardSignal } from "./core/title-guard-signal.ts";

/** The title the tab shows while guarding. */
const PLAIN_TITLE = plainTitleFor(location.host);

/** The document's own title property, which the guard stands in front of. */
const NATIVE_TITLE = Object.getOwnPropertyDescriptor(Document.prototype, "title");

/** Whether the title is guarded; on until the content script, reading the settings, says off. */
let isGuarding = true;

/** The title the page last asked for. */
let titleThePageWants = document.title;

/** Write the tab's title past the guard. */
function writeTitle(title: string): void {
  NATIVE_TITLE?.set?.call(document, title);
}

/** Read the tab's title past the guard. */
function readTitle(): string {
  return String(NATIVE_TITLE?.get?.call(document) ?? "");
}

/** Put the plain title back if the page changed it, keeping what the page wanted. */
function keepPlain(): void {
  if (!isGuarding) return;
  const shown = readTitle();
  if (shown === PLAIN_TITLE) return;
  if (shown !== "") titleThePageWants = shown;
  writeTitle(PLAIN_TITLE);
}

Object.defineProperty(document, "title", {
  configurable: true,
  get(): string {
    return isGuarding ? PLAIN_TITLE : readTitle();
  },
  set(title: unknown): void {
    if (isGuarding) {
      titleThePageWants = String(title);
      writeTitle(PLAIN_TITLE);
    } else {
      writeTitle(String(title));
    }
  },
});

/** Watches the head for a title written straight into the page. */
const headObserver = new MutationObserver(keepPlain);

/** Watch the head once there is one; until then, watch for it. */
function watchTheHead(): void {
  if (document.head) {
    headObserver.observe(document.head, { subtree: true, childList: true, characterData: true });
    keepPlain();
    return;
  }
  const rootObserver = new MutationObserver(() => {
    if (!document.head) return;
    rootObserver.disconnect();
    watchTheHead();
  });
  rootObserver.observe(document.documentElement ?? document, { childList: true, subtree: true });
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
    writeTitle(PLAIN_TITLE);
  }
}

document.addEventListener(
  TITLE_GUARD_GREETING,
  (event) => document.addEventListener(String((event as CustomEvent).detail), followSignal),
  { once: true },
);

watchTheHead();
