/**
 * The settings page: the mode on chat sites without one of their own, the groups of detail to
 * change, and whether replies show the real details. Every change saves at once.
 */
import { DETAIL_GROUPS, type DetailGroup } from "./core/types.ts";
import { loadSettings, type PasteMode, type Settings, saveSettings } from "./settings.ts";

/** What each group is called on the page, and what it becomes. */
const GROUP_LABELS: Readonly<Record<DetailGroup, string>> = {
  names: "Names of people, swapped for Jane Doe and others",
  contacts: "Email addresses, phone numbers and profile links, swapped for example ones",
  identifiers: "Card, ID, tax, health and bank numbers, wallets, IP addresses and API keys",
  addresses: "Street addresses and postcodes, left out",
  places: "Towns and cities, widened to their region",
  schools: "Schools, widened to their kind",
  employers: "Employers, widened to their sector",
  ages: "Ages, widened to a range",
  dates: "Dates and telling years, widened to a month or part of a decade",
};

/** Save settings and say so. */
async function save(settings: Settings): Promise<void> {
  await saveSettings(settings);
  const saved = document.getElementById("saved");
  if (saved) saved.textContent = "Saved.";
}

/** Draw the page from the settings and wire each control to save. */
async function main(): Promise<void> {
  const settings = await loadSettings();
  for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="mode"]')) {
    radio.checked = radio.value === settings.defaultMode;
    radio.addEventListener("change", async () => {
      const latest = await loadSettings();
      await save({ ...latest, defaultMode: radio.value as PasteMode });
    });
  }
  const groupsFieldset = document.getElementById("groups");
  for (const group of DETAIL_GROUPS) {
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = !settings.groupsTurnedOff.includes(group);
    checkbox.addEventListener("change", async () => {
      const latest = await loadSettings();
      const turnedOff = new Set(latest.groupsTurnedOff);
      if (checkbox.checked) turnedOff.delete(group);
      else turnedOff.add(group);
      await save({
        ...latest,
        groupsTurnedOff: DETAIL_GROUPS.filter((each) => turnedOff.has(each)),
      });
    });
    const text = document.createElement("span");
    text.textContent = GROUP_LABELS[group];
    const label = document.createElement("label");
    label.append(checkbox, text);
    groupsFieldset?.append(label);
  }
  const typing = document.getElementById("check-while-typing") as HTMLInputElement | null;
  if (typing) {
    typing.checked = settings.checkWhileTyping;
    typing.addEventListener("change", async () => {
      const latest = await loadSettings();
      await save({ ...latest, checkWhileTyping: typing.checked });
    });
  }
  const replies = document.getElementById("show-real-details") as HTMLInputElement | null;
  if (replies) {
    replies.checked = settings.showRealDetailsInReplies;
    replies.addEventListener("change", async () => {
      const latest = await loadSettings();
      await save({ ...latest, showRealDetailsInReplies: replies.checked });
    });
  }
}

main().catch((error: unknown) => console.error("Stand-In's settings page could not start:", error));
