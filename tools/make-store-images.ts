/**
 * Draw the Chrome Web Store images into `store/images/` from the real, built extension, in the
 * family's shared frames (`tools/store-frames.ts`, the same file in No Sale, Plot Armor and
 * Plainlink) and in the brand guide's order: (1) the effect, the preview panel over a paste;
 * (2) the message box without and with Stand-In; (3) the popup, close up; (4) control, the panel
 * with one change kept and one made vaguer; (5) privacy, the closing line over the welcome page.
 * Then the 440x280 small promo tile and the 1400x560 marquee tile, name and icon only. The chat
 * page is the made-up `store/demo-chat.html` (`tools/promo-shots.ts` takes every picture). The
 * look is the family's brand guide: cream paper, dark ink for words, and Stand-In's plum.
 *
 * Run after `npm run build`: `node tools/make-store-images.ts` (needs Playwright's Chromium).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { chromium, type Page } from "playwright";

import { type PictureBox, POPUP_WIDTH_PIXELS, takePromoShots } from "./promo-shots.ts";
import {
  cardPicture,
  type FamilyMember,
  familyClosingLine,
  familyColors,
  familyFontFaceCss,
  marqueeTilePage,
  marqueeTileSizeInPixels,
  pictureAreaHeightInPixels,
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

/** The part of the chat page the first screenshot shows: the panel and the message box. */
const EFFECT_CROP: PictureBox = { x: 100, y: 100, width: 840, height: 640 };

/** A PNG as a data address, for an `<img>`. */
function dataAddressOf(pngBytes: Buffer): string {
  return `data:image/png;base64,${pngBytes.toString("base64")}`;
}

/** A PNG's width in CSS pixels: half its width in device pixels, from its header. */
function cssWidthOf(png: Buffer): number {
  return png.readUInt32BE(16) / 2;
}

/** Part of a page's picture on a card, scaled to a height. */
function croppedCardPicture(
  pageDataUrl: string,
  pageWidthPixels: number,
  crop: PictureBox,
  heightPixels: number,
): string {
  const scale = heightPixels / crop.height;
  return `<div class="card" style="width:${crop.width * scale}px;height:${heightPixels}px;overflow:hidden">
    <img alt="" src="${pageDataUrl}" style="display:block;width:${pageWidthPixels * scale}px;
      margin:${-crop.y * scale}px 0 0 ${-crop.x * scale}px"></div>`;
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
    <div>${label(`Without ${member.name}`, familyColors.muted)}${cardPicture(beforeDataUrl, widthPixels, 400)}</div>
    <div>${label(`With ${member.name}`, member.deepAccent)}${cardPicture(afterDataUrl, widthPixels, 400)}</div>
  </div>`;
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
        "Check what a chat learns about you.",
        "Paste as usual. Stand-In shows each change before it goes in.",
        croppedCardPicture(
          dataAddressOf(shots.pageWithPanel),
          cssWidthOf(shots.pageWithPanel),
          EFFECT_CROP,
          pictureAreaHeightInPixels.withSubline,
        ),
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
        "Ask the question. Leave out who you are.",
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
        null,
        cardPicture(
          dataAddressOf(shots.popupPreview),
          POPUP_WIDTH_PIXELS * 2.2,
          pictureAreaHeightInPixels.headlineOnly,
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
        cardPicture(
          dataAddressOf(shots.panelAdjusted),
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
        "No account, no analytics, no server. The rules run on your computer.",
        cardPicture(dataAddressOf(shots.welcome), 1000, pictureAreaHeightInPixels.withSubline),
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
      marqueeTilePage(fontFaceCss, standIn, cardPicture(dataAddressOf(shots.panel), 700, 440)),
    ),
  );
  await drawingBrowser.close();
}

await main();
