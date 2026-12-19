/**
 * The settings page: the mode on chat sites without one of their own, the groups of detail to
 * change, the private list of words to always hide, whether typing is checked, and whether
 * replies show the real details. Every change saves at once.
 */
import {
  CUSTOM_TERM_DEFAULT_REPLACEMENTS,
  CUSTOM_TERM_KIND_LABELS,
  CUSTOM_TERM_KINDS,
  type CustomTerm,
  type CustomTermKind,
  customTermsFrom,
  withCustomTerm,
} from "./core/custom-terms.ts";
import { DETAIL_GROUPS, type DetailGroup } from "./core/types.ts";
import { loadSettings, type PasteMode, type Settings, saveSettings } from "./settings.ts";

/** What each group is called on the page, and what it becomes. */
const GROUP_LABELS: Readonly<Record<DetailGroup, string>> = {
  custom: "Words on your own list, below",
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

/** A select of the kinds of entry, one chosen. */
function kindSelect(chosen: CustomTermKind, label: string): HTMLSelectElement {
  const select = document.createElement("select");
  select.setAttribute("aria-label", label);
  for (const kind of CUSTOM_TERM_KINDS) {
    const option = document.createElement("option");
    option.value = kind;
    option.textContent = CUSTOM_TERM_KIND_LABELS[kind];
    option.selected = kind === chosen;
    select.append(option);
  }
  return select;
}

/** What an entry of a kind becomes when it has no replacement, as a hint in its box. */
function defaultReplacementHint(kind: CustomTermKind): string {
  return kind === "name"
    ? "becomes a stand-in name"
    : `becomes “${CUSTOM_TERM_DEFAULT_REPLACEMENTS[kind]}”`;
}

/** Save the list, read fresh from storage and changed by a function, and draw it again. */
async function changeList(change: (terms: readonly CustomTerm[]) => CustomTerm[]): Promise<void> {
  const latest = await loadSettings();
  await save({ ...latest, customTerms: customTermsFrom(change(latest.customTerms)) });
  await drawList();
}

/** Draw the private list, each entry editable and removable. */
async function drawList(): Promise<void> {
  const list = document.getElementById("my-terms");
  if (!list) return;
  const { customTerms } = await loadSettings();
  list.replaceChildren();
  customTerms.forEach((term, position) => {
    const row = document.createElement("li");
    row.className = "term-row";
    const text = document.createElement("input");
    text.type = "text";
    text.maxLength = 80;
    text.value = term.text;
    text.setAttribute("aria-label", "Word or phrase");
    const kind = kindSelect(term.kind, `What “${term.text}” is`);
    const replacement = document.createElement("input");
    replacement.type = "text";
    replacement.maxLength = 80;
    replacement.value = term.replacement;
    replacement.placeholder = defaultReplacementHint(term.kind);
    replacement.setAttribute("aria-label", `What “${term.text}” becomes`);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", `Remove “${term.text}”`);
    const update = (): Promise<void> =>
      changeList((terms) =>
        terms.map((each, index) =>
          index === position
            ? {
                text: text.value,
                kind: kind.value as CustomTermKind,
                replacement: replacement.value,
              }
            : each,
        ),
      );
    text.addEventListener("change", update);
    kind.addEventListener("change", update);
    replacement.addEventListener("change", update);
    remove.addEventListener("click", () =>
      changeList((terms) => terms.filter((_each, index) => index !== position)),
    );
    row.append(text, kind, replacement, remove);
    list.append(row);
  });
}

/** Wire the form that adds an entry to the private list. */
function wireAddForm(): void {
  const form = document.getElementById("add-term") as HTMLFormElement | null;
  const text = document.getElementById("new-term") as HTMLInputElement | null;
  const kindHolder = document.getElementById("new-kind") as HTMLSelectElement | null;
  const replacement = document.getElementById("new-replacement") as HTMLInputElement | null;
  if (!form || !text || !kindHolder || !replacement) return;
  const kind = kindSelect("name", "What it is");
  kind.id = "new-kind";
  kindHolder.replaceWith(kind);
  replacement.placeholder = defaultReplacementHint("name");
  kind.addEventListener("change", () => {
    replacement.placeholder = defaultReplacementHint(kind.value as CustomTermKind);
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (text.value.trim() === "") return;
    await changeList((terms) =>
      withCustomTerm(terms, {
        text: text.value,
        kind: kind.value as CustomTermKind,
        replacement: replacement.value,
      }),
    );
    text.value = "";
    replacement.value = "";
    text.focus();
  });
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
  wireAddForm();
  await drawList();
  const typing = document.getElementById("check-while-typing") as HTMLInputElement | null;
  if (typing) {
    typing.checked = settings.checkWhileTyping;
    typing.addEventListener("change", async () => {
      const latest = await loadSettings();
      await save({ ...latest, checkWhileTyping: typing.checked });
    });
  }
  wireCheckbox("plain-tab-titles", settings.plainTabTitles, (checked, latest) => ({
    ...latest,
    plainTabTitles: checked,
  }));
  wireCheckbox("block-chat-trackers", settings.blockChatTrackers, (checked, latest) => ({
    ...latest,
    blockChatTrackers: checked,
  }));
  const replies = document.getElementById("show-real-details") as HTMLInputElement | null;
  if (replies) {
    replies.checked = settings.showRealDetailsInReplies;
    replies.addEventListener("change", async () => {
      const latest = await loadSettings();
      await save({ ...latest, showRealDetailsInReplies: replies.checked });
    });
  }
}

/** Show one setting's checkbox, and save the setting when it changes. */
function wireCheckbox(
  checkboxId: string,
  isChecked: boolean,
  withChange: (checked: boolean, latest: Settings) => Settings,
): void {
  const checkbox = document.getElementById(checkboxId) as HTMLInputElement | null;
  if (!checkbox) return;
  checkbox.checked = isChecked;
  checkbox.addEventListener("change", async () => {
    const latest = await loadSettings();
    await save(withChange(checkbox.checked, latest));
  });
}

main().catch((error: unknown) => console.error("Stand-In's settings page could not start:", error));
