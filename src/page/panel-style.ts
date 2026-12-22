/**
 * The stylesheet of the preview panel and the toast, in the family's tokens with Stand-In's plum
 * and lilac. It lives in a closed shadow root, so the chat's styles cannot reach it and its own
 * cannot leak out.
 */
export const PANEL_STYLESHEET = `
:host { all: initial; }
.stand-in {
  --ground: #f5f1e8; --card: #ffffff; --ink: #1f2430; --muted: #666a76; --hairline: #e4ded1;
  --accent: #5b2a6e; --on-accent: #ffffff; --bright: #c9a3e6; --swap: #f1e7f8;
  font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--ink);
  color-scheme: light dark;
}
@media (prefers-color-scheme: dark) {
  .stand-in {
    --ground: #141a28; --card: #1b2233; --ink: #f5f1e8; --muted: #a9adb8; --hairline: #2a3142;
    --accent: #c9a3e6; --on-accent: #141a28; --bright: #c9a3e6; --swap: #2e2340;
  }
}
.panel {
  position: fixed; z-index: 2147483647; width: min(440px, calc(100vw - 24px));
  max-height: min(70vh, 560px); display: flex; flex-direction: column;
  background: var(--ground); border: 1px solid var(--hairline); border-radius: 12px;
  box-shadow: 0 12px 40px rgba(20, 26, 40, 0.28);
}
.brand { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--hairline); }
.brand strong { font-size: 14px; }
.brand .summary { color: var(--muted); margin-left: auto; }
.body { overflow: auto; padding: 10px 14px; display: grid; grid-auto-rows: max-content; gap: 10px; }
.preview {
  white-space: pre-wrap; word-break: break-word; background: var(--card); border: 1px solid var(--hairline);
  border-radius: 8px; padding: 8px 10px; max-height: 160px; overflow: auto;
}
.held { white-space: nowrap; }
.mark { white-space: pre-wrap; font: inherit; color: inherit; border: 0; padding: 0 2px; border-radius: 3px; cursor: pointer; }
.mark.swapped { background: var(--swap); box-shadow: inset 0 -2px 0 var(--accent); }
.mark.generalised { background: var(--swap); box-shadow: inset 0 -2px 0 var(--bright); }
.mark.kept { background: transparent; box-shadow: inset 0 -1px 0 var(--muted); color: var(--muted); }
@media (forced-colors: active) { .mark:not(.kept) { text-decoration: underline 2px; } }
.changes { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.change { display: grid; grid-template-columns: auto 1fr auto; gap: 8px; align-items: start; }
.change .words { overflow-wrap: anywhere; }
.change .from { color: var(--muted); }
.change .kind { color: var(--muted); font-size: 12px; }
.change .note { grid-column: 2 / 4; color: var(--muted); font-size: 12px; }
button { font: inherit; cursor: pointer; }
.toggle {
  width: 18px; height: 18px; margin-top: 1px; border-radius: 4px; border: 1.5px solid var(--accent);
  background: transparent; color: var(--on-accent); padding: 0; line-height: 14px; font-size: 12px;
}
.toggle[aria-checked="true"] { background: var(--accent); }
.steps { display: inline-flex; gap: 2px; }
.step {
  min-width: 26px; height: 22px; border-radius: 6px; border: 1px solid var(--hairline);
  background: var(--card); color: var(--ink); padding: 0 6px;
}
.step:disabled { opacity: 0.35; cursor: default; }
.hint { color: var(--muted); font-size: 12px; margin: 0; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 14px 12px; border-top: 1px solid var(--hairline); }
.primary, .secondary {
  border-radius: 16px; padding: 5px 12px; border: 1px solid var(--accent);
}
.primary { background: var(--accent); color: var(--on-accent); font-weight: 600; }
.secondary { background: transparent; color: var(--accent); }
.actions .cancel { margin-left: auto; }
kbd { font: 11px ui-monospace, Menlo, monospace; opacity: 0.8; margin-left: 4px; }
.panel:focus { outline: none; }
button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
.toast {
  position: fixed; z-index: 2147483647; right: 16px; bottom: 16px; display: flex; align-items: center; gap: 10px;
  background: var(--ground); border: 1px solid var(--hairline); border-radius: 12px; padding: 8px 12px;
  box-shadow: 0 8px 28px rgba(20, 26, 40, 0.25); max-width: min(420px, calc(100vw - 32px));
}
.toast .link { border: 0; background: none; color: var(--accent); font-weight: 600; padding: 2px 4px; }
.live-mark {
  position: fixed; z-index: 2147483646; pointer-events: none; border-radius: 3px;
  background: rgba(201, 163, 230, 0.32); box-shadow: inset 0 -2px 0 #5b2a6e;
}
.live-copy {
  position: fixed; z-index: -1; visibility: hidden; overflow: hidden; border-style: solid;
  border-color: transparent; overflow-wrap: break-word; word-wrap: break-word;
}
.live-badge {
  position: fixed; z-index: 2147483646; display: inline-flex; align-items: center; gap: 5px;
  font: 600 12px/1 system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--accent);
  background: var(--ground); border: 1px solid var(--hairline); border-radius: 999px;
  padding: 4px 9px 4px 6px; box-shadow: 0 2px 10px rgba(20, 26, 40, 0.18);
}
.always { justify-self: start; border: 0; background: none; color: var(--accent); font-weight: 600; padding: 0; }
.term-form { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.term-form input, .term-form select {
  font: inherit; min-width: 0; padding: 3px 6px; border: 1px solid var(--hairline); border-radius: 6px;
  background: var(--card); color: var(--ink);
}
.term-form input { flex: 1 1 140px; }
.term-form .small { padding: 3px 10px; }
.term-form .link { border: 0; background: none; color: var(--muted); padding: 2px 4px; }
`;
