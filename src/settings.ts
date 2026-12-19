/**
 * Stand-In's settings, kept in `chrome.storage.local`: what a paste does on each chat site, which
 * kinds of detail are changed, the person's own words to always hide, whether typing is checked
 * too, whether replies show the real details again, and how chats are kept from trackers. Local storage, never sync: the list of
 * words stays on this device.
 */
import { type CustomTerm, customTermsFrom } from "./core/custom-terms.ts";
import { DETAIL_GROUPS, type DetailGroup } from "./core/types.ts";

/** What a paste into a chat does. */
export type PasteMode = "off" | "preview" | "auto";

/** Every mode, in the order the popup offers them. */
export const PASTE_MODES: readonly PasteMode[] = ["off", "preview", "auto"];

/** The settings as stored. */
export interface Settings {
  /** The mode on a chat site with no mode of its own. */
  readonly defaultMode: PasteMode;
  /** A mode per site, by host name, where the person chose one in the popup. */
  readonly siteModes: Readonly<Record<string, PasteMode>>;
  /** The groups of detail left as written. */
  readonly groupsTurnedOff: readonly DetailGroup[];
  /** Whether the chat's replies show the real details in place of the stand-ins. */
  readonly showRealDetailsInReplies: boolean;
  /**
   * Whether what the person types is checked too: details are marked in the message box as they
   * are typed, and a message that still holds some is held when it is sent, for the panel.
   */
  readonly checkWhileTyping: boolean;
  /** The person's own words to always hide, kept on this device only. */
  readonly customTerms: readonly CustomTerm[];
  /** Whether a chat's tab shows only the site's name, so scripts reading the title learn nothing. */
  readonly plainTabTitles: boolean;
  /** Whether session recorders and ad pixels are blocked on chat sites. */
  readonly blockChatTrackers: boolean;
}

/** The key the settings are stored under. */
export const SETTINGS_KEY = "settings";

/**
 * The settings of a new install: Preview everywhere, every group on, replies left as they are,
 * typing checked, chats kept from trackers. Installing is the opt-in the plan asks for; Preview shows every change before it
 * goes in, and the check on send shows them before a typed message goes.
 */
export const DEFAULT_SETTINGS: Settings = {
  defaultMode: "preview",
  siteModes: {},
  groupsTurnedOff: [],
  showRealDetailsInReplies: false,
  checkWhileTyping: true,
  customTerms: [],
  plainTabTitles: true,
  blockChatTrackers: true,
};

/** Whether a value is a paste mode. */
function isPasteMode(value: unknown): value is PasteMode {
  return typeof value === "string" && (PASTE_MODES as readonly string[]).includes(value);
}

/** Read stored settings, filling in anything missing or malformed from the defaults. */
export function settingsFrom(stored: unknown): Settings {
  if (typeof stored !== "object" || stored === null) {
    return DEFAULT_SETTINGS;
  }
  const record = stored as Record<string, unknown>;
  const siteModesValue = record.siteModes;
  const siteModes: Record<string, PasteMode> = {};
  if (typeof siteModesValue === "object" && siteModesValue !== null) {
    for (const [host, mode] of Object.entries(siteModesValue)) {
      if (isPasteMode(mode)) {
        siteModes[host] = mode;
      }
    }
  }
  const groupsValue = Array.isArray(record.groupsTurnedOff) ? record.groupsTurnedOff : [];
  return {
    defaultMode: isPasteMode(record.defaultMode)
      ? record.defaultMode
      : DEFAULT_SETTINGS.defaultMode,
    siteModes,
    groupsTurnedOff: groupsValue.filter((group): group is DetailGroup =>
      (DETAIL_GROUPS as readonly unknown[]).includes(group),
    ),
    showRealDetailsInReplies: record.showRealDetailsInReplies === true,
    checkWhileTyping: record.checkWhileTyping !== false,
    customTerms: customTermsFrom(record.customTerms),
    plainTabTitles: record.plainTabTitles !== false,
    blockChatTrackers: record.blockChatTrackers !== false,
  };
}

/** The mode on a site. */
export function modeForSite(settings: Settings, host: string): PasteMode {
  return settings.siteModes[host] ?? settings.defaultMode;
}

/** Settings with one site's mode changed. */
export function withSiteMode(settings: Settings, host: string, mode: PasteMode): Settings {
  return { ...settings, siteModes: { ...settings.siteModes, [host]: mode } };
}

/** Read the settings from storage. */
export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  return settingsFrom(stored[SETTINGS_KEY]);
}

/** Write the settings to storage. */
export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
}
