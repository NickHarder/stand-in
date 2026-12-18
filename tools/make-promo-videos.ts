/**
 * Make Stand-In's two promo videos into `store/`, in the family's look (cream paper, dark ink,
 * Inter, Stand-In's plum and lilac) and in the brand guide's five beats, captions only:
 *
 * - `promo-trailer.mp4`: 40 seconds, 1920x1080, with music (`tools/promo-music.ts`), for the
 *   listing's YouTube video: the name; a paste into a chat with the details that point to the
 *   person ringed; Stand-In's panel holding the paste; the message box before and after; the
 *   popup's modes, Auto pressed; the end card, which names the chats it works on (`src/sites.ts`).
 * - `promo-video.mp4`: 19 seconds, 1280x720, silent, for social posts: the same scenes but the
 *   before and after, quicker.
 *
 * Every picture of a page, the panel or the popup is the real extension, built from this
 * repository, on the made-up chat page (`tools/promo-shots.ts`), so no chat site's look, name or
 * mark appears in a picture. Run after `npm run build`:
 *
 *     node tools/make-promo-videos.ts [--stills <directory>]
 *
 * --stills saves two stills of every scene of both cuts and encodes nothing, to check the framing.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { CHAT_SITES } from "../src/sites.ts";
import { beatSeconds, type MusicPlan, promoMusicWav } from "./promo-music.ts";
import { type PictureBox, takePromoShots } from "./promo-shots.ts";
import {
  type Filming,
  film,
  type PointerStop,
  pointerPath,
  pointerPresses,
  pointerSvg,
  poppedIn,
  type StageAnimation,
  sceneShown,
  shownBetween,
  slammedIn,
  stills,
} from "./promo-stage.ts";
import { familyFontFaceCss } from "./store-frames.ts";

/** The repository's root, one folder above this tool, and where the videos go. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");
const STORE_FOLDER = join(REPOSITORY_ROOT, "store");

/** Where `--stills` asks the stills to go, if it does. */
const STILLS_ARGUMENT_INDEX = process.argv.indexOf("--stills");
const STILLS_FOLDER =
  STILLS_ARGUMENT_INDEX >= 0 ? process.argv[STILLS_ARGUMENT_INDEX + 1] : undefined;

/** The family's paper and ink, and Stand-In's plum and lilac (`src/icons/icon.svg`). */
const PAPER_COLOR = "#f5f1e8";
const INK_COLOR = "#1f2430";
const MUTED_COLOR = "#666a76";
const ACCENT_COLOR = "#5b2a6e";
const BRIGHT_ACCENT_COLOR = "#c9a3e6";

/** The family's closing line, and Stand-In's summary for the end card (the brand guide). */
const CLOSING_LINE = "Nothing leaves your browser.";
const SUMMARY_SENTENCE = "Swaps your name, age and contact details for stand-ins.";

/** The chats Stand-In works on, by the names people know, as one line: "A, B and C". */
const SITE_NAMES = CHAT_SITES.map((site) => site.name);
const SITES_LINE = `${SITE_NAMES.slice(0, -1).join(", ")} and ${SITE_NAMES.at(-1) ?? ""}`;

/** The scenes, in order. */
const SCENE_NAMES = ["open", "problem", "fix", "result", "control", "close"] as const;
type SceneName = (typeof SCENE_NAMES)[number];

/** A cut of the video: when each scene starts and ends, its size, its file and its music. */
interface Cut {
  readonly fileName: string;
  readonly totalSeconds: number;
  readonly scale: number;
  readonly withMusic: boolean;
  /** Each scene's start and end, in seconds; a scene a cut leaves out is absent. */
  readonly sceneSeconds: Partial<Record<SceneName, readonly [number, number]>>;
}

/** The trailer follows the brand guide's outline, a scene on each bar line of the music. */
const TRAILER_CUT: Cut = {
  fileName: "promo-trailer.mp4",
  totalSeconds: 40,
  scale: 1.5,
  withMusic: true,
  sceneSeconds: {
    open: [0, 3],
    problem: [3, 10],
    fix: [10, 18],
    result: [18, 26],
    control: [26, 34],
    close: [34, 40],
  },
};

/** The short video: the same story, quicker, without the before and after. */
const SHORT_CUT: Cut = {
  fileName: "promo-video.mp4",
  totalSeconds: 19,
  scale: 1,
  withMusic: false,
  sceneSeconds: {
    open: [0, 2],
    problem: [2, 6.5],
    fix: [6.5, 11],
    control: [11, 15.5],
    close: [15.5, 19],
  },
};

/** The music: A major, its parts on the trailer's cuts; F sharp minor under the problem. */
const TRAILER_MUSIC_PLAN: MusicPlan = {
  totalSeconds: TRAILER_CUT.totalSeconds,
  problemSeconds: 3,
  fixSeconds: 10,
  closeSeconds: 34,
  problemChords: [
    [66, 69, 73],
    [62, 66, 69],
    [66, 69, 73],
    [61, 65, 68],
  ],
  grooveChords: [
    [69, 73, 76],
    [64, 68, 71],
    [66, 69, 73],
    [62, 66, 69],
  ],
  closingChord: [69, 73, 76],
};

const shots = await takePromoShots();

/** A PNG or SVG as a data address, for an `<img>`. */
function dataAddressOf(bytes: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${bytes.toString("base64")}`;
}

/** A PNG's width in CSS pixels: half its width in device pixels, from its header. */
function cssWidthOf(png: Buffer): number {
  return png.readUInt32BE(16) / 2;
}

const ICON_ADDRESS = dataAddressOf(
  readFileSync(join(REPOSITORY_ROOT, "src/icons/icon.svg")),
  "image/svg+xml",
);

/** The message box, large, in the middle of the stage (it is about 722 CSS pixels wide). */
const BOX_WIDTH_PIXELS = cssWidthOf(shots.boxWith);
const BOX_PLACE = { left: 0, top: 210, scale: 1.4 };
const BOX_LEFT_PIXELS = (1280 - BOX_WIDTH_PIXELS * BOX_PLACE.scale) / 2;

/** The details of the paste on the stage, each marked a little larger than its words. */
const DETAIL_RINGS = shots.detailBoxesOnPage.map((box: PictureBox) => ({
  left: BOX_LEFT_PIXELS + (box.x - shots.boxOnPage.x + 1 - 2) * BOX_PLACE.scale,
  top: BOX_PLACE.top + (box.y - shots.boxOnPage.y + 1 - 1) * BOX_PLACE.scale,
  width: (box.width + 4) * BOX_PLACE.scale,
  height: (box.height + 3) * BOX_PLACE.scale,
}));

/** The panel, on the right, larger than life. */
const PANEL_SCALE = 1.35;
const PANEL_WIDTH_PIXELS = cssWidthOf(shots.panel) * PANEL_SCALE;
const PANEL_PLACE = { left: 1280 - 80 - PANEL_WIDTH_PIXELS, top: 80 };

/** The popup, larger than life, on the right, and its Auto button on the stage. */
const POPUP_SCALE = 1.6;
const POPUP_PLACE = { left: 1280 - 100 - shots.popupSize.width * POPUP_SCALE, top: 210 };
const AUTO_ON_STAGE = {
  x:
    POPUP_PLACE.left +
    (shots.autoButtonOnPopup.x + shots.autoButtonOnPopup.width / 2) * POPUP_SCALE,
  y:
    POPUP_PLACE.top +
    (shots.autoButtonOnPopup.y + shots.autoButtonOnPopup.height / 2) * POPUP_SCALE,
};

/** The message box before and after, the after revealed by a sweep from the left. */
function beforeAndAfter(idPrefix: string): string {
  const shownWidth = BOX_WIDTH_PIXELS * BOX_PLACE.scale;
  return `<div class="at window" id="${idPrefix}-window" style="left:${BOX_LEFT_PIXELS}px;top:${BOX_PLACE.top}px;width:${shownWidth}px">
    <img src="${dataAddressOf(shots.boxWithout, "image/png")}" style="display:block;width:${shownWidth}px" alt="">
    <img class="at" id="${idPrefix}-after" src="${dataAddressOf(shots.boxWith, "image/png")}" style="left:0;top:0;width:${shownWidth}px;clip-path:inset(0 100% 0 0)" alt="">
    <div class="at" id="${idPrefix}-sweep" style="top:0;left:0;bottom:0;width:6px;background:${BRIGHT_ACCENT_COLOR};box-shadow:0 0 24px ${BRIGHT_ACCENT_COLOR};opacity:0"></div>
  </div>
  <span class="label pop at" id="${idPrefix}-label-before" style="left:${BOX_LEFT_PIXELS}px;top:${BOX_PLACE.top - 52}px;background:#8a8f98">Without Stand-In</span>
  <span class="label pop at" id="${idPrefix}-label-after" style="left:${BOX_LEFT_PIXELS}px;top:${BOX_PLACE.top - 52}px;background:${ACCENT_COLOR}">With Stand-In</span>`;
}

/** The sweep from before to after, at a time, across a width. */
function sweepAnimations(
  idPrefix: string,
  sweepSeconds: number,
  widthPixels: number,
): StageAnimation[] {
  return [
    {
      selector: `#${idPrefix}-label-before`,
      keyframes: [
        { at: sweepSeconds - 1.4, opacity: 0, transform: "translateY(20px)" },
        { at: sweepSeconds - 1.1, opacity: 1, transform: "none" },
        { at: sweepSeconds, opacity: 1, transform: "none" },
        { at: sweepSeconds + 0.1, opacity: 0, transform: "none" },
      ],
    },
    {
      selector: `#${idPrefix}-after`,
      keyframes: [
        { at: sweepSeconds, clipPath: "inset(0 100% 0 0)", easing: "cubic-bezier(.65,0,.35,1)" },
        { at: sweepSeconds + 0.8, clipPath: "inset(0 0% 0 0)" },
      ],
    },
    {
      selector: `#${idPrefix}-sweep`,
      keyframes: [
        { at: sweepSeconds - 0.001, opacity: 0, transform: "translateX(0px)" },
        {
          at: sweepSeconds,
          opacity: 1,
          transform: "translateX(0px)",
          easing: "cubic-bezier(.65,0,.35,1)",
        },
        { at: sweepSeconds + 0.8, opacity: 1, transform: `translateX(${widthPixels - 6}px)` },
        { at: sweepSeconds + 1.0, opacity: 0, transform: `translateX(${widthPixels - 6}px)` },
      ],
    },
    poppedIn(`#${idPrefix}-label-after`, sweepSeconds + 0.85),
  ];
}

/** What the panel's changes say, one line each, beside it in the fix scene. */
const FIX_LINES = [
  "Names become Jane Doe.",
  "An age becomes a range.",
  "A town becomes its state.",
];

const STAGE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
  ${familyFontFaceCss(REPOSITORY_ROOT)}
  * { box-sizing: border-box; }
  body { margin: 0; width: 1280px; height: 720px; overflow: hidden; background: ${PAPER_COLOR};
    color: ${INK_COLOR}; font-family: "Family Inter", sans-serif; }
  .scene { position: absolute; inset: 0; opacity: 0; overflow: hidden; background: ${PAPER_COLOR}; }
  .at { position: absolute; }
  .centered { left: 0; right: 0; text-align: center; }
  .caption { font-size: 52px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.1; }
  .sub { font-size: 27px; font-weight: 500; color: ${MUTED_COLOR}; line-height: 1.35; }
  .pop { opacity: 0; }
  .window { border-radius: 20px; overflow: hidden; background: #fff;
    box-shadow: 0 24px 60px rgba(40, 36, 28, .22); }
  .label { padding: 7px 16px; border-radius: 999px; font-size: 19px; font-weight: 700; color: #fff; }
  .ring { position: absolute; border-bottom: 4px solid ${ACCENT_COLOR}; border-radius: 6px;
    opacity: 0; background: rgba(201, 163, 230, .45); mix-blend-mode: multiply; }
  .pointer { position: absolute; left: 0; top: 0; opacity: 0; z-index: 10; }
  .pointer svg { display: block; filter: drop-shadow(0 3px 4px rgba(0,0,0,.35)); }
</style></head><body>
  <div class="scene" id="open">
    <img class="at pop" id="open-icon" src="${ICON_ADDRESS}" style="left:550px;top:150px;width:180px;height:180px" alt="">
    <div class="at centered pop" id="open-name" style="top:350px;font-size:104px;font-weight:800;letter-spacing:-0.03em">Stand-In</div>
  </div>

  <div class="scene" id="problem">
    <div class="at centered caption pop" id="problem-caption" style="top:50px">A chat keeps what you paste.</div>
    <img class="at window pop" id="problem-box" src="${dataAddressOf(shots.boxWithout, "image/png")}" style="left:${BOX_LEFT_PIXELS}px;top:${BOX_PLACE.top}px;width:${BOX_WIDTH_PIXELS * BOX_PLACE.scale}px" alt="">
    ${DETAIL_RINGS.map((ring, ringIndex) => `<div class="ring" id="problem-ring-${ringIndex}" style="left:${ring.left}px;top:${ring.top}px;width:${ring.width}px;height:${ring.height}px"></div>`).join("")}
    <div class="at centered sub pop" id="problem-sub" style="top:${BOX_PLACE.top + 250}px">Your name, your age, your town, your son’s name and age, your email.</div>
  </div>

  <div class="scene" id="fix">
    <div class="at" style="left:80px;top:150px;width:${PANEL_PLACE.left - 110}px">
      <div class="caption pop" id="fix-caption">Stand-In holds<br>the paste<br>first.</div>
      ${FIX_LINES.map((line, lineIndex) => `<div class="sub pop" id="fix-line-${lineIndex}" style="margin-top:${lineIndex === 0 ? 40 : 12}px">${line}</div>`).join("")}
      <div class="sub pop" id="fix-enter" style="margin-top:40px;color:${ACCENT_COLOR};font-weight:700">Press Enter to paste it changed.</div>
    </div>
    <img class="at window pop" id="fix-panel" src="${dataAddressOf(shots.panel, "image/png")}" style="left:${PANEL_PLACE.left}px;top:${PANEL_PLACE.top}px;width:${PANEL_WIDTH_PIXELS}px;border-radius:14px" alt="">
  </div>

  <div class="scene" id="result">
    <div class="at centered caption pop" id="result-caption" style="top:50px">The question stays. You don’t.</div>
    ${beforeAndAfter("result")}
    <div class="at centered sub pop" id="result-sub" style="top:${BOX_PLACE.top + 250}px">The chat answers Jane Doe, and the answer still fits.</div>
  </div>

  <div class="scene" id="control">
    <div class="at" style="left:90px;top:170px;width:620px">
      <div class="caption pop" id="control-caption">Preview, Auto or Off,<br>chat by chat.</div>
      <div class="sub pop" id="control-sub" style="margin-top:28px;width:560px">In Auto, pastes go in changed, and Undo is one click.</div>
    </div>
    <img class="at window" id="control-popup" src="${dataAddressOf(shots.popupPreview, "image/png")}" style="left:${POPUP_PLACE.left}px;top:${POPUP_PLACE.top}px;width:${shots.popupSize.width * POPUP_SCALE}px;border-radius:14px" alt="">
    <img class="at window" id="control-popup-auto" src="${dataAddressOf(shots.popupAuto, "image/png")}" style="left:${POPUP_PLACE.left}px;top:${POPUP_PLACE.top}px;width:${shots.popupSize.width * POPUP_SCALE}px;border-radius:14px;opacity:0" alt="">
  </div>

  <div class="scene" id="close">
    <img class="at pop" id="close-icon" src="${ICON_ADDRESS}" style="left:565px;top:70px;width:150px;height:150px" alt="">
    <div class="at centered pop" id="close-name" style="top:236px;font-size:92px;font-weight:800;letter-spacing:-0.03em">Stand-In</div>
    <div class="at centered pop" id="close-summary" style="top:370px;font-size:36px;font-weight:600">${SUMMARY_SENTENCE}</div>
    <div class="at centered pop" id="close-line" style="top:428px;font-size:36px;font-weight:700;color:${ACCENT_COLOR}">${CLOSING_LINE}</div>
    <div class="at centered sub pop" id="close-sites" style="top:492px;font-size:24px">On ${SITES_LINE}.</div>
    <div class="at centered pop" id="close-store" style="top:560px"><span style="display:inline-block;background:${INK_COLOR};color:${PAPER_COLOR};border-radius:999px;padding:14px 32px;font-size:28px;font-weight:700">Free on the Chrome Web Store</span></div>
  </div>

  <div class="pointer" id="pointer"><div id="pointer-press">${pointerSvg}</div></div>
  <div class="at" style="left:0;right:0;bottom:0;height:10px;background:${ACCENT_COLOR};z-index:20"></div>
</body></html>`;

/** Every animation of a cut: the scenes' own moments are in the trailer's seconds from the scene's start. */
function animationsOf(cut: Cut): StageAnimation[] {
  const animations: StageAnimation[] = [];
  const pointerStops: PointerStop[] = [{ at: 0, x: 1300, y: 760, shown: false }];
  const pointerPressSeconds: number[] = [];
  for (const sceneName of SCENE_NAMES) {
    const sceneTimes = cut.sceneSeconds[sceneName];
    if (sceneTimes === undefined) continue;
    const [startSeconds, endSeconds] = sceneTimes;
    const trailerTimes = TRAILER_CUT.sceneSeconds[sceneName] ?? sceneTimes;
    // A shorter cut plays a scene's moments closer together, in the same proportions.
    const pace = (endSeconds - startSeconds) / (trailerTimes[1] - trailerTimes[0]);
    const at = (trailerOffsetSeconds: number): number => startSeconds + trailerOffsetSeconds * pace;
    animations.push(sceneShown(`#${sceneName}`, startSeconds, endSeconds, cut.totalSeconds));
    if (sceneName === "open") {
      animations.push(poppedIn("#open-icon", at(0.1), "scale(.3) rotate(-12deg)"));
      animations.push(slammedIn("#open-name", at(0.45)));
    }
    if (sceneName === "problem") {
      animations.push(poppedIn("#problem-caption", at(0.05)));
      animations.push(poppedIn("#problem-box", at(0.2), "translateY(40px) scale(.97)"));
      DETAIL_RINGS.forEach((_ring, ringIndex) => {
        animations.push(
          poppedIn(`#problem-ring-${ringIndex}`, at(1.2 + ringIndex * 0.45), "scale(1.25)"),
        );
      });
      animations.push(poppedIn("#problem-sub", at(1.6 + DETAIL_RINGS.length * 0.45)));
    }
    if (sceneName === "fix") {
      animations.push(poppedIn("#fix-caption", at(0.05)));
      animations.push(poppedIn("#fix-panel", at(0.5), "translateY(60px) scale(.94)"));
      FIX_LINES.forEach((_line, lineIndex) => {
        animations.push(poppedIn(`#fix-line-${lineIndex}`, at(1.8 + lineIndex * 0.9)));
      });
      animations.push(poppedIn("#fix-enter", at(5.0)));
    }
    if (sceneName === "result") {
      animations.push(poppedIn("#result-caption", at(0.05)));
      animations.push(poppedIn("#result-window", at(0.1), "translateY(40px) scale(.97)"));
      animations.push(...sweepAnimations("result", at(2.0), BOX_WIDTH_PIXELS * BOX_PLACE.scale));
      animations.push(poppedIn("#result-sub", at(3.6)));
    }
    if (sceneName === "control") {
      animations.push(poppedIn("#control-caption", at(0.05)));
      const clickSeconds = at(2.6);
      pointerStops.push(
        { at: at(1.0), x: AUTO_ON_STAGE.x - 160, y: AUTO_ON_STAGE.y + 260, shown: false },
        { at: at(1.1), x: AUTO_ON_STAGE.x - 160, y: AUTO_ON_STAGE.y + 260, shown: true },
        { at: clickSeconds - 0.3, x: AUTO_ON_STAGE.x, y: AUTO_ON_STAGE.y + 4, shown: true },
        { at: endSeconds - 0.001, x: AUTO_ON_STAGE.x, y: AUTO_ON_STAGE.y + 4, shown: true },
        { at: endSeconds, x: AUTO_ON_STAGE.x, y: AUTO_ON_STAGE.y + 4, shown: false },
      );
      pointerPressSeconds.push(clickSeconds);
      animations.push(
        shownBetween("#control-popup-auto", clickSeconds + 0.05, endSeconds + 1, 0.12),
      );
      animations.push(poppedIn("#control-sub", clickSeconds + 0.6));
    }
    if (sceneName === "close") {
      animations.push(poppedIn("#close-icon", at(0.05), "scale(.3)"));
      animations.push(slammedIn("#close-name", at(0.2)));
      animations.push(poppedIn("#close-summary", at(0.8)));
      animations.push(poppedIn("#close-line", at(1.4)));
      animations.push(poppedIn("#close-sites", at(1.9)));
      animations.push(poppedIn("#close-store", at(2.4)));
    }
  }
  animations.push(pointerPath("#pointer", pointerStops));
  animations.push(pointerPresses("#pointer-press", pointerPressSeconds));
  return animations;
}

/** Save two stills of every scene of a cut. */
async function saveStills(cut: Cut, filming: Filming, stillsFolder: string): Promise<void> {
  mkdirSync(stillsFolder, { recursive: true });
  const moments = SCENE_NAMES.flatMap((sceneName) => {
    const sceneTimes = cut.sceneSeconds[sceneName];
    if (sceneTimes === undefined) return [];
    const [startSeconds, endSeconds] = sceneTimes;
    return [
      { name: `${sceneName}-a`, seconds: startSeconds + (endSeconds - startSeconds) * 0.3 },
      { name: `${sceneName}-b`, seconds: endSeconds - 0.3 },
    ];
  });
  const pictures = await stills(
    filming,
    moments.map((moment) => moment.seconds),
  );
  pictures.forEach((picture, pictureIndex) => {
    const moment = moments[pictureIndex];
    if (moment !== undefined) {
      writeFileSync(join(stillsFolder, `${cut.fileName}-${moment.name}.png`), picture);
    }
  });
}

if (TRAILER_MUSIC_PLAN.fixSeconds % beatSeconds !== 0) {
  throw new Error("make-promo-videos: the fix must fall on a beat");
}
for (const cut of [TRAILER_CUT, SHORT_CUT]) {
  const filming: Filming = {
    stageHtml: STAGE_HTML,
    animations: animationsOf(cut),
    totalSeconds: cut.totalSeconds,
    framesPerSecond: 30,
    scale: cut.scale,
    outputPath: join(STORE_FOLDER, cut.fileName),
    ...(cut.withMusic && STILLS_FOLDER === undefined
      ? { musicWav: promoMusicWav(TRAILER_MUSIC_PLAN) }
      : {}),
  };
  if (STILLS_FOLDER !== undefined) {
    await saveStills(cut, filming, STILLS_FOLDER);
    continue;
  }
  await film(filming);
  console.log(`store/${cut.fileName}`);
}
