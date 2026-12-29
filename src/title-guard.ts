/**
 * The title guard, run in the chat page's own world before its scripts: the tab shows only the
 * site's name, whatever the page sets, so a script on the page that reads the title (an ad pixel,
 * an analytics tag) learns nothing of what the chat is about. The title the page wanted is kept
 * here alone, and put back when the setting is turned off.
 *
 * It reads nothing else and sends nothing anywhere.
 */
import { installTitleGuard } from "./page/title-guard-install.ts";

installTitleGuard(document, location.host);
