/**
 * The one word the content script says to the title guard in the page. The guard runs in the page's
 * own world, where it can stand in front of the page's scripts; the content script, which reads the
 * settings, tells it to keep guarding or to stop.
 *
 * Any script on the page could send the same event, so the name it goes by is agreed afresh in each
 * page: before the page's first script runs, the content script sends the guard a random name, and
 * the guard listens to that name alone.
 */

/** The event that carries the agreed name, sent once, before the page's scripts run. */
export const TITLE_GUARD_GREETING = "stand-in:title-guard";

/** The event the title guard dispatches once its greeting listener is in place. */
export const TITLE_GUARD_READY = "stand-in:title-guard-ready";

/** What a later event says: guard the title, or give the page its own title back. */
export type TitleGuardSignal = "on" | "off";
