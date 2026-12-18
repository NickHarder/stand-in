/**
 * The extension family's store frames, the same file in Plot Armor, Plainlink and No Sale: the HTML
 * of a 1280x800 screenshot, the 440x280 small promo tile and the 1400x560 marquee tile, laid out
 * once so the three listings match (the brand guide's "Store listing assets"). Each repository's
 * image script captures its own pictures and hands them to these frames; only the name, the icon,
 * the accent and the words change. Text is set in Inter from the pinned font file in
 * `store/fonts/` (SIL Open Font License), never the machine's system font, so the art is the same
 * on every computer.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** The family's shared colours: cream ground, ink, muted text, hairlines, white cards. */
export const familyColors = {
  cream: "#f5f1e8",
  ink: "#1f2430",
  muted: "#666a76",
  hairline: "#e4ded1",
  card: "#ffffff",
} as const;

/** The line every listing of the family closes on. */
export const familyClosingLine = "Nothing leaves your browser.";

/** The store's sizes, in pixels. */
export const screenshotSizeInPixels = { width: 1280, height: 800 } as const;
export const smallTileSizeInPixels = { width: 440, height: 280 } as const;
export const marqueeTileSizeInPixels = { width: 1400, height: 560 } as const;

/** What one extension brings to the frames. */
export interface FamilyMember {
  /** The extension's name, as the manifest says it. */
  readonly name: string;
  /** Its deep accent, from the brand guide. */
  readonly deepAccent: string;
  /** Its icon, as a data URL (SVG or PNG). */
  readonly iconDataUrl: string;
}

/**
 * The `@font-face` rule for the pinned Inter, with the font inlined, so a page set with
 * `setContent` needs no file access.
 *
 * @param repositoryRoot - The repository's root, which holds `store/fonts/`.
 * @returns CSS that defines the "Family Inter" face.
 */
export function familyFontFaceCss(repositoryRoot: string): string {
  const fontBytes = readFileSync(join(repositoryRoot, "store/fonts/inter-latin-wght-normal.woff2"));
  const fontDataUrl = `data:font/woff2;base64,${fontBytes.toString("base64")}`;
  return `@font-face{font-family:"Family Inter";font-style:normal;font-weight:100 900;
    font-display:block;src:url(${fontDataUrl}) format("woff2")}`;
}

/** The base style every frame shares. */
function baseStyle(fontFaceCss: string, width: number, height: number): string {
  return `${fontFaceCss}
  html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden}
  body{background:${familyColors.cream};color:${familyColors.ink};box-sizing:border-box;
    font-family:"Family Inter",sans-serif;-webkit-font-smoothing:antialiased}
  .card{display:block;background:${familyColors.card};border-radius:12px;
    box-shadow:0 1px 0 ${familyColors.hairline},0 16px 44px rgba(31,36,48,.16)}`;
}

/** A picture as an `<img class="card">`, scaled to fit a box and never past its own size. */
export function cardPicture(
  pictureDataUrl: string,
  maximumWidthInPixels: number,
  maximumHeightInPixels: number,
): string {
  return `<img class="card" alt="" src="${pictureDataUrl}"
    style="max-width:${maximumWidthInPixels}px;max-height:${maximumHeightInPixels}px">`;
}

/**
 * Two pictures side by side, each under a label: "Without <name>" in muted grey and
 * "With <name>" in the accent.
 */
export function beforeAfterPictures(
  member: FamilyMember,
  beforeDataUrl: string,
  afterDataUrl: string,
  maximumHeightInPixels: number,
): string {
  const label = (text: string, background: string): string =>
    `<span style="display:inline-block;margin:0 0 12px;padding:6px 14px;border-radius:8px;
      background:${background};color:#fff;font-size:18px;font-weight:700">${text}</span>`;
  return `<div style="display:flex;gap:32px;align-items:flex-start">
    <div>${label(`Without ${member.name}`, familyColors.muted)}${cardPicture(beforeDataUrl, 544, maximumHeightInPixels - 48)}</div>
    <div>${label(`With ${member.name}`, member.deepAccent)}${cardPicture(afterDataUrl, 544, maximumHeightInPixels - 48)}</div>
  </div>`;
}

/** The height left for the picture under a headline alone, and under a headline and a subline. */
export const pictureAreaHeightInPixels = { headlineOnly: 576, withSubline: 528 } as const;

/**
 * One 1280x800 screenshot: the headline (44 px, weight 600) and an optional subline (26 px, 500)
 * at the top, never more than two lines of text, and the picture centred in the rest.
 *
 * @param fontFaceCss - From `familyFontFaceCss`.
 * @param headline - Verb first, at most eight words.
 * @param subline - One short line, or null.
 * @param pictureHtml - The picture: `cardPicture` or `beforeAfterPictures`, or any HTML.
 * @returns The page to capture at 1280x800.
 */
export function screenshotPage(
  fontFaceCss: string,
  headline: string,
  subline: string | null,
  pictureHtml: string,
): string {
  const sublineHtml = subline === null ? "" : `<p class="subline">${subline}</p>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><style>
  ${baseStyle(fontFaceCss, screenshotSizeInPixels.width, screenshotSizeInPixels.height)}
  body{display:flex;flex-direction:column;align-items:center;padding:56px 80px 0}
  h1{margin:0;font-size:44px;font-weight:600;letter-spacing:-0.6px;line-height:1.2;text-align:center}
  .subline{margin:10px 0 0;font-size:26px;font-weight:500;color:${familyColors.muted};text-align:center}
  .stage{flex:1;width:100%;display:flex;align-items:center;justify-content:center;padding:0 0 32px}
  </style><h1>${headline}</h1>${sublineHtml}<div class="stage">${pictureHtml}</div></html>`;
}

/**
 * The 440x280 small promo tile: the icon on the left and the name on the right, nothing else, so
 * it reads at half size (Chrome's image rules).
 */
export function smallTilePage(fontFaceCss: string, member: FamilyMember): string {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><style>
  ${baseStyle(fontFaceCss, smallTileSizeInPixels.width, smallTileSizeInPixels.height)}
  body{display:flex;align-items:center;justify-content:center;gap:12px}
  img{width:136px;height:136px;margin-left:-16px}
  h1{margin:0;font-size:46px;font-weight:800;letter-spacing:-1px}
  </style><img alt="" src="${member.iconDataUrl}"><h1>${member.name}</h1></html>`;
}

/**
 * The 1400x560 marquee tile: the icon and the name on the left, one picture of the product on the
 * right, on a white card.
 */
export function marqueeTilePage(
  fontFaceCss: string,
  member: FamilyMember,
  pictureHtml: string,
): string {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><style>
  ${baseStyle(fontFaceCss, marqueeTileSizeInPixels.width, marqueeTileSizeInPixels.height)}
  body{display:flex;align-items:center;padding:0 80px 0 96px;gap:64px}
  .brand{flex:0 0 440px}
  .brand img{display:block;width:176px;height:176px;margin:0 0 8px -22px}
  h1{margin:0;font-size:76px;font-weight:800;letter-spacing:-2px;line-height:1.05}
  .picture{flex:1;display:flex;align-items:center;justify-content:center}
  </style><div class="brand"><img alt="" src="${member.iconDataUrl}"><h1>${member.name}</h1></div>
  <div class="picture">${pictureHtml}</div></html>`;
}
