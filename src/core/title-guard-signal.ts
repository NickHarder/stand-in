/**
 * The one word the content script says to the title guard in the page: the name of the event it
 * sends, and what it carries. The guard runs in the page's own world, where it can stand in front
 * of the page's scripts; the content script, which reads the settings, tells it to keep guarding
 * or to stop.
 */

/** The event the content script sends on the document. */
export const TITLE_GUARD_EVENT = "stand-in:title-guard";

/** What the event says: guard the title, or give the page its own title back. */
export type TitleGuardSignal = "on" | "off";
