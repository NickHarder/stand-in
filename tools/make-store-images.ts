/**
 * Draw the Chrome Web Store images into `store/images/` from the real, built extension, in the
 * family's shared frames (`tools/store-frames.ts`, the same file in No Sale, Plot Armor and
 * Plainlink) and in the brand guide's order: (1) the effect, the preview panel over a paste;
 * (2) the message box without and with Stand-In; (3) the popup, close up; (4) control, the panel
 * with one change kept and one made vaguer; (5) privacy, the closing line over four short facts.
 * Then the 440x280 small promo tile and the 1400x560 marquee tile, name and icon only. The chat
 * page is the made-up `store/demo-chat.html` (`tools/promo-shots.ts` takes every picture). The
 * look is the family's brand guide: cream paper, dark ink for words, and Stand-In's plum.
 *
 * Run after `npm run build`: `node tools/make-store-images.ts` (needs Playwright's Chromium).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { chromium, type Page } from "playwright";

import {
  type CloseUp,
  type PictureBox,
  POPUP_WIDTH_PIXELS,
  takePromoShots,
} from "./promo-shots.ts";
import {
  cardPicture,
  croppedPicture,
  type FamilyMember,
  familyClosingLine,
  familyColors,
  familyFontFaceCss,
  marqueeTilePage,
  marqueeTileSizeInPixels,
  pictureAreaHeightInPixels,
  privacyFactsPicture,
  screenshotPage,
  screenshotSizeInPixels,
  smallTilePage,
  smallTileSizeInPixels,
} from "./store-frames.ts";

/** The repository's root, one folder above this tool. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");

/** Where the images go. */
const STORE_IMAGES_FOLDER = join(REPOSITORY_ROOT, "store", "images");

/** Stand-In's deep accent, as in `src/icons/icon.svg`. */
const ACCENT_COLOR = "#5b2a6e";

/** A PNG as a data address, for an `<img>`. */
function dataAddressOf(pngBytes: Buffer): string {
  return `data:image/png;base64,${pngBytes.toString("base64")}`;
}

/** A PNG's width in CSS pixels: half its width in device pixels, from its header. */
function cssWidthOf(png: Buffer): number {
  return png.readUInt32BE(16) / 2;
}

/** A message box as a card with the box's own round corners, so none of the page shows. */
function roundedCard(dataUrl: string, widthPixels: number): string {
  return `<img alt="" class="card" src="${dataUrl}" style="display:block;width:${widthPixels}px;border-radius:30px">`;
}

/**
 * The message box without Stand-In above the box with it, each under a label as in the family's
 * side-by-side frame: a chat's box is wide and short, so the two stack.
 */
function stackedBeforeAfter(
  member: FamilyMember,
  beforeDataUrl: string,
  afterDataUrl: string,
  widthPixels: number,
): string {
  const label = (text: string, background: string): string =>
    `<span style="display:inline-block;margin:0 0 10px;padding:6px 14px;border-radius:8px;
      background:${background};color:#fff;font-size:18px;font-weight:700">${text}</span>`;
  return `<div style="display:flex;flex-direction:column;gap:26px">
    <div>${label(`Without ${member.name}`, familyColors.muted)}${roundedCard(beforeDataUrl, widthPixels)}</div>
    <div>${label(`With ${member.name}`, member.deepAccent)}${roundedCard(afterDataUrl, widthPixels)}</div>
  </div>`;
}

/** How large the close-up message box is drawn in the first screenshot. */
const CLOSE_UP_SCALE = 1.5;

/** The corner of the demo page's message box, in CSS pixels of a close-up picture. */
const CLOSE_UP_CORNER_PIXELS = 34;

/** The message box without Stand-In, close up, each detail that points to the person lit. */
function markedBoxHtml({ boxWithout, boxOnPage, detailBoxesOnPage }: CloseUp): string {
  const scale = CLOSE_UP_SCALE;
  const marks = detailBoxesOnPage
    .map(
      (box: PictureBox) =>
        `<div style="position:absolute;left:${(box.x - boxOnPage.x - 1) * scale}px;top:${(box.y - boxOnPage.y) * scale}px;width:${(box.width + 4) * scale}px;height:${(box.height + 3) * scale}px;background:rgba(201,163,230,.55);border-bottom:5px solid ${ACCENT_COLOR};border-radius:8px;mix-blend-mode:multiply"></div>`,
    )
    .join("");
  return `<div class="card" style="position:relative;overflow:hidden;border-radius:${CLOSE_UP_CORNER_PIXELS * scale}px;width:${cssWidthOf(boxWithout) * scale}px">
    <img alt="" src="${dataAddressOf(boxWithout)}" style="display:block;width:100%">${marks}</div>`;
}

/** What the privacy screenshot says, each true for everyone and checkable in the code. */
const PRIVACY_FACTS = [
  "No account.",
  "No network requests.",
  "The rules run in your browser.",
  "Your messages are never stored.",
];

/** The panel's message and first four rows, as large as a box allows: the part to read. */
function panelTopPicture(
  panel: Buffer,
  fourRowsHeight: number,
  maximumWidth: number,
  maximumHeight: number,
): string {
  const width = cssWidthOf(panel);
  const scale = Math.min(maximumWidth / width, maximumHeight / fourRowsHeight);
  const crop = { x: 0, y: 0, width, height: fourRowsHeight };
  return croppedPicture(dataAddressOf(panel), width, crop, scale);
}

/** Draw one page of HTML at a size and return it as a PNG, once its pinned font has loaded. */
async function drawImage(
  page: Page,
  size: { readonly width: number; readonly height: number },
  pageHtml: string,
): Promise<Buffer> {
  await page.setViewportSize(size);
  await page.setContent(pageHtml);
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot();
}

/** Write one image into `store/images/`. */
function writeStoreImage(fileName: string, image: Buffer): void {
  writeFileSync(join(STORE_IMAGES_FOLDER, fileName), image);
  console.log(`store/images/${fileName}`);
}

/** Draw every store image. */
async function main(): Promise<void> {
  mkdirSync(STORE_IMAGES_FOLDER, { recursive: true });
  const shots = await takePromoShots();

  const drawingBrowser = await chromium.launch();
  const drawingPage = await drawingBrowser.newPage({ deviceScaleFactor: 1 });
  const iconSvgText = readFileSync(join(REPOSITORY_ROOT, "src/icons/icon.svg"), "utf8");
  const standIn: FamilyMember = {
    name: "Stand-In",
    deepAccent: ACCENT_COLOR,
    iconDataUrl: `data:image/svg+xml;base64,${Buffer.from(iconSvgText).toString("base64")}`,
  };
  const fontFaceCss = familyFontFaceCss(REPOSITORY_ROOT);

  writeStoreImage(
    "screenshot-1-effect.png",
    await drawImage(
      drawingPage,
      screenshotSizeInPixels,
      screenshotPage(
        fontFaceCss,
        "You\u2019re about to tell a chatbot all this.",
        `${shots.detailBoxesOnPage.length} details about you, lit up. Stand-In catches them first.`,
        markedBoxHtml(shots.closeUp),
      ),
    ),
  );
  writeStoreImage(
    "screenshot-2-before-after.png",
    await drawImage(
      drawingPage,
      screenshotSizeInPixels,
      screenshotPage(
        fontFaceCss,
        "The question stays. You don\u2019t.",
        "Your name becomes Jane Doe, your age a range, your town its state.",
        stackedBeforeAfter(
          standIn,
          dataAddressOf(shots.boxWithout),
          dataAddressOf(shots.boxWith),
          cssWidthOf(shots.boxWith) * 1.3,
        ),
      ),
    ),
  );
  writeStoreImage(
    "screenshot-3-popup.png",
    await drawImage(
      drawingPage,
      screenshotSizeInPixels,
      screenshotPage(
        fontFaceCss,
        "Choose how much it asks, chat by chat.",
        "Preview shows each change. Auto makes them, with Undo.",
        cardPicture(
          dataAddressOf(shots.popupPreview),
          POPUP_WIDTH_PIXELS * 2.2,
          pictureAreaHeightInPixels.withSubline,
        ),
      ),
    ),
  );
  writeStoreImage(
    "screenshot-4-control.png",
    await drawImage(
      drawingPage,
      screenshotSizeInPixels,
      screenshotPage(
        fontFaceCss,
        "Keep any detail, or say even less.",
        "Click a change to keep it as written. Press + for a vaguer one.",
        panelTopPicture(
          shots.panelAdjusted,
          shots.fourRowsHeight.adjusted,
          1000,
          pictureAreaHeightInPixels.withSubline,
        ),
      ),
    ),
  );
  writeStoreImage(
    "screenshot-5-privacy.png",
    await drawImage(
      drawingPage,
      screenshotSizeInPixels,
      screenshotPage(
        fontFaceCss,
        familyClosingLine,
        null,
        privacyFactsPicture(standIn, PRIVACY_FACTS),
      ),
    ),
  );
  writeStoreImage(
    "promo-tile-440x280.png",
    await drawImage(drawingPage, smallTileSizeInPixels, smallTilePage(fontFaceCss, standIn)),
  );
  writeStoreImage(
    "marquee-tile-1400x560.png",
    await drawImage(
      drawingPage,
      marqueeTileSizeInPixels,
      marqueeTilePage(
        fontFaceCss,
        standIn,
        panelTopPicture(shots.panel, shots.fourRowsHeight.asOpened, 700, 470),
      ),
    ),
  );
  await drawingBrowser.close();
}

await main();
