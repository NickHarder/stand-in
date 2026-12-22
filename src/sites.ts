/**
 * The chat sites Stand-In works on. Each is one line here and one match pattern in the manifest
 * (a test holds the two together).
 */

/** A chat site. */
export interface ChatSite {
  /** Its name, as the popup and the store listing say it. */
  readonly name: string;
  /** Its host name. */
  readonly host: string;
}

/** The chat sites, in the order the listing names them. */
export const CHAT_SITES: readonly ChatSite[] = [
  { name: "ChatGPT", host: "chatgpt.com" },
  { name: "Claude", host: "claude.ai" },
  { name: "Gemini", host: "gemini.google.com" },
  // Copilot is moving from the first address to the second; an account not moved yet stays on the first.
  { name: "Copilot", host: "copilot.microsoft.com" },
  { name: "Copilot", host: "copilot.com" },
  { name: "Perplexity", host: "www.perplexity.ai" },
];

/** Each chat site's name once, though a site may have two addresses. */
export const CHAT_SITE_NAMES: readonly string[] = [...new Set(CHAT_SITES.map((site) => site.name))];

/** The chat site a URL is on, if any. */
export function chatSiteOf(url: string | undefined): ChatSite | undefined {
  if (!url) {
    return undefined;
  }
  try {
    const host = new URL(url).host;
    return CHAT_SITES.find((site) => site.host === host);
  } catch {
    return undefined;
  }
}
