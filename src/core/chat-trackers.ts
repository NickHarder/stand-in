/**
 * Keeping what is said in a chat from the trackers on the chat's own page. Two studies found chat
 * sites passing conversation titles and whole prompts to ad and analytics scripts, mostly through
 * the page title and session recording ("Penny for Your Prompts", Stony Brook, and "Tracking
 * Conversations", UC Davis; both preprints). So, on chat sites:
 *
 * - the tab title is only the site's name, so a script that reads the title learns nothing;
 * - session recorders and ad pixels are blocked, by Chrome's own blocking rules, for requests a
 *   chat site makes and no other.
 *
 * The rules are written here and built into `tracker-rules.json`; nothing is fetched.
 */
import { CHAT_SITES } from "../sites.ts";

/** One blocking rule, as Chrome's `declarativeNetRequest` reads it. */
export interface TrackerRule {
  readonly id: number;
  readonly priority: number;
  readonly action: { readonly type: "block" };
  readonly condition: {
    readonly initiatorDomains: readonly string[];
    readonly resourceTypes: readonly string[];
    readonly requestDomains?: readonly string[];
    readonly urlFilter?: string;
  };
}

/**
 * Chat sites whose requests are guarded, beyond the ones Stand-In works on. Blocking needs no
 * access to a site, so these are guarded though Stand-In does not read their pages.
 */
const OTHER_CHAT_HOSTS: readonly string[] = [
  "chat.deepseek.com",
  "chat.mistral.ai",
  "poe.com",
  "character.ai",
  "www.meta.ai",
  "grok.com",
  "chat.qwen.ai",
  "pi.ai",
];

/** Every host whose requests the rules guard: Stand-In's chat sites first. */
export const TRACKER_GUARDED_HOSTS: readonly string[] = [
  ...CHAT_SITES.map((site) => site.host),
  ...OTHER_CHAT_HOSTS,
];

/** Session recorders: services that record what is typed and shown on a page. */
export const SESSION_RECORDER_HOSTS: readonly string[] = [
  "clarity.ms",
  "hotjar.com",
  "hotjar.io",
  "fullstory.com",
  "logrocket.io",
  "logrocket.com",
  "lr-ingest.io",
  "lr-ingest.com",
  "mouseflow.com",
  "smartlook.com",
  "smartlook.cloud",
  "luckyorange.com",
  "luckyorange.net",
  "inspectlet.com",
  "crazyegg.com",
  "quantummetric.com",
  "contentsquare.net",
  "decibelinsight.net",
  "glassboxdigital.io",
  "sessioncam.com",
];

/** Ad pixels: the scripts and addresses that send a visit, and what is on the page, to ad networks. */
export const AD_PIXEL_ADDRESSES: readonly string[] = [
  "||connect.facebook.net^",
  "||facebook.com/tr^",
  "||doubleclick.net^",
  "||googleadservices.com^",
  "||googlesyndication.com^",
  "||bat.bing.com^",
  "||px.ads.linkedin.com^",
  "||snap.licdn.com^",
  "||analytics.tiktok.com^",
  "||ct.pinterest.com^",
  "||static.ads-twitter.com^",
  "||ads-api.twitter.com^",
  "||analytics.twitter.com^",
  "||alb.reddit.com^",
  "||tr.snapchat.com^",
  "||sc-static.net/scevent",
  "||q.quora.com^",
];

/** What a recorder may load or send: anything but the page itself. */
const RECORDER_RESOURCE_TYPES: readonly string[] = [
  "script",
  "xmlhttprequest",
  "ping",
  "image",
  "websocket",
  "sub_frame",
  "other",
];

/** What a pixel may load or send; never a frame, where a sign-in with the same company may open. */
const PIXEL_RESOURCE_TYPES: readonly string[] = [
  "script",
  "xmlhttprequest",
  "ping",
  "image",
  "other",
];

/** Every blocking rule: the recorders in one rule, then one rule for each pixel address. */
export const CHAT_TRACKER_RULES: readonly TrackerRule[] = [
  {
    id: 1,
    priority: 1,
    action: { type: "block" },
    condition: {
      initiatorDomains: TRACKER_GUARDED_HOSTS,
      requestDomains: SESSION_RECORDER_HOSTS,
      resourceTypes: RECORDER_RESOURCE_TYPES,
    },
  },
  ...AD_PIXEL_ADDRESSES.map((urlFilter, index) => ({
    id: index + 2,
    priority: 1,
    action: { type: "block" as const },
    condition: {
      initiatorDomains: TRACKER_GUARDED_HOSTS,
      urlFilter,
      resourceTypes: PIXEL_RESOURCE_TYPES,
    },
  })),
];

/** The id of the rule set in the manifest. */
export const CHAT_TRACKER_RULESET_ID = "chat-trackers";

/** The plain title of a chat site's tabs: the site's own name, or "Chat". */
export function plainTitleFor(host: string): string {
  return CHAT_SITES.find((site) => site.host === host)?.name ?? "Chat";
}

/** The line on trackers blocked on a tab lately, by how many Chrome's rules blocked. */
export function trackerLine(isBlocking: boolean, blockedCount: number): string {
  if (!isBlocking) return "Tracker blocking is off in the settings.";
  if (blockedCount === 0) return "No trackers tried to load here lately.";
  if (blockedCount === 1) return "1 tracker blocked here lately.";
  return `${blockedCount} trackers blocked here lately.`;
}
