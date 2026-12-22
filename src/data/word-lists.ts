/**
 * The large lists, places and first names, as one module: the build writes it once, as
 * `word-lists.js`, for the content script and the welcome page to share (`tools/build-extension.ts`).
 */
export { FIRST_NAME_ENTRIES } from "./first-names.ts";
export { LESS_COMMON_FIRST_NAMES } from "./less-common-first-names.ts";
export { PLACE_LINES } from "./places.ts";
