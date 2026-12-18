# Stand-In: instructions for coding agents

Read `README.md` first. Before a commit: `npm run typecheck && npm run lint && npm test`, and
`npm run e2e` when anything under `src/page/`, `src/content-script.ts` or the manifest changes.

- Strict TypeScript, Biome, `.ts` suffixes on relative imports. Names say what the thing is; a doc
  comment on every module, class, function and exported constant.
- Test first under `tests/` with vitest. Never weaken a test to make it pass.
- `src/core/` is pure: no `chrome`, no DOM, no network. Every detector returns spans with a ladder
  (rung 0 is the text as written).
- The chat page is hostile: build DOM with `src/page/dom.ts`, never with HTML strings (Trusted
  Types), draw only in the closed shadow root, and put text in through `src/page/composer.ts`.
- Nothing leaves the browser: no `fetch`, no remote code, no analytics. A new permission or host
  needs the owner's say and a line in `docs/store/listing.md`.
- Wording follows the family's brand guide: "your browser", one-line popup instructions, no
  exclamation marks, no "AI", "powerful", "seamless" or "simply" in the extension's own words.
- Conventional Commits. Work on a branch and open a pull request; never push to `main`.
