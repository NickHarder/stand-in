/**
 * The right-click menu that puts a selected word on the private list: one parent item that quotes
 * the selection, and under it one item for every kind of entry. A selection is tidied of the
 * spaces and stray punctuation it drags along before it becomes an entry.
 */
import {
  CUSTOM_TERM_KINDS,
  type CustomTerm,
  type CustomTermKind,
  LONGEST_CUSTOM_TERM,
  withCustomTerm,
} from "./custom-terms.ts";

/** One item of the menu, as `chrome.contextMenus.create` takes it. */
export interface AlwaysHideMenuItem {
  readonly id: string;
  readonly title: string;
  readonly parentId?: string;
}

/** The parent item's id. */
const PARENT_ID = "always-hide";

/** What each kind's item says. */
const ITEM_TITLES: Readonly<Record<CustomTermKind, string>> = {
  name: "As a name",
  health: "As a health condition",
  workplace: "As a workplace",
  place: "As a place",
  other: "As something else",
};

/** The id of the item for one kind. */
function itemIdOf(kind: CustomTermKind): string {
  return `${PARENT_ID}-${kind}`;
}

/** Every item of the menu, the parent first; `%s` is the selection, as Chrome fills it in. */
export const ALWAYS_HIDE_MENU_ITEMS: readonly AlwaysHideMenuItem[] = [
  { id: PARENT_ID, title: "Always hide “%s”" },
  ...CUSTOM_TERM_KINDS.map((kind) => ({
    id: itemIdOf(kind),
    title: ITEM_TITLES[kind],
    parentId: PARENT_ID,
  })),
];

/** Quotes, brackets and sentence punctuation a selection may carry at either end. */
const STRAY_EDGES_PATTERN = /^[\s"'“”‘’«»()[\]{}.,;:!?…]+|[\s"'“”‘’«»()[\]{}.,;:!?…]+$/gu;

/** The kind an item names, if it names one. */
function kindOfItem(itemId: string): CustomTermKind | undefined {
  return CUSTOM_TERM_KINDS.find((kind) => itemIdOf(kind) === itemId);
}

/** The entry a selection makes under one item, or nothing when it cannot be an entry. */
export function termFromSelection(selection: string, itemId: string): CustomTerm | undefined {
  const kind = kindOfItem(itemId);
  if (kind === undefined) return undefined;
  const text = selection.replace(/\s+/g, " ").replace(STRAY_EDGES_PATTERN, "");
  if (text === "" || text.length > LONGEST_CUSTOM_TERM) return undefined;
  return { text, kind, replacement: "" };
}

/** The list with a selection's entry put on it, or nothing when the selection adds nothing. */
export function listWithSelection(
  terms: readonly CustomTerm[],
  selection: string,
  itemId: string,
): CustomTerm[] | undefined {
  const term = termFromSelection(selection, itemId);
  return term === undefined ? undefined : withCustomTerm(terms, term);
}
