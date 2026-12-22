/**
 * Make Stand-In's promo videos into `store/`, to the family's promo plan ("Promo review and
 * relaunch plan"): one idea, *The question stays. You don't.*, opened on the viewer's own problem
 * rather than the logo, with the family's brand codes (the icon in the corner from the first
 * frame, the subtract stroke and its sting, the shared end card):
 *
 * - `promo-trailer.mp4`: 30 seconds, 1920x1080, with music (`tools/promo-music.ts`), for the
 *   listing's YouTube video: a message about to go to a chatbot, each detail that points to the
 *   person lit one by one ("You're about to tell a chatbot all this."); the subtract, which sweeps
 *   the details away and leaves the stand-ins ("The question stays. You don't."); Stand-In's panel
 *   holding the paste, close up; the same marks while typing; the popup's modes; the end card,
 *   which names the chats.
 * - `promo-video.mp4`: 15 seconds, 1280x720, with music, for X and LinkedIn: the details, the
 *   subtract, the end card.
 * - `promo-short.mp4`: the same 15 seconds upright, 1080x1920, for Shorts, Reels and TikTok.
 *
 * Every picture of a page, the panel or the popup is the real extension, built from this
 * repository, on the made-up chat page (`tools/promo-shots.ts`), so no chat site's look, name or
 * mark appears in a picture. Run after `npm run build`:
 *
 *     node tools/make-promo-videos.ts [--stills <directory>]
 *
 * --stills saves two stills of every scene of every cut and encodes nothing, to check the framing.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { CHAT_SITE_NAMES } from "../src/sites.ts";
import { beatSeconds, type MusicPlan, promoMusicWav } from "./promo-music.ts";
import { DEMO_DETAILS, DEMO_PASTE, type PictureBox, takePromoShots } from "./promo-shots.ts";
import {
  cameraMovedIn,
  cornerIconHtml,
  cornerIconShown,
  easings,
  endCardAnimations,
  endCardHtml,
  type FamilyBrand,
  type Filming,
  familyStageCss,
  film,
  flownIn,
  type PointerStop,
  pointerPath,
  pointerPresses,
  pointerSvg,
  poppedIn,
  type StageAnimation,
  sceneShown,
  shownBetween,
  shownOnCut,
  slammedIn,
  stageSize,
  stills,
  subtractAnimations,
  subtractStrokeHtml,
  uprightStageSize,
} from "./promo-stage.ts";
import { familyFontFaceCss } from "./store-frames.ts";

/** The repository's root, one folder above this tool, and where the videos go. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");
const STORE_FOLDER = join(REPOSITORY_ROOT, "store");

/** Where `--stills` asks the stills to go, if it does. */
const STILLS_ARGUMENT_INDEX = process.argv.indexOf("--stills");
const STILLS_FOLDER =
  STILLS_ARGUMENT_INDEX >= 0 ? process.argv[STILLS_ARGUMENT_INDEX + 1] : undefined;

/** Stand-In's plum and lilac (`src/icons/icon.svg`). */
const ACCENT_COLOR = "#5b2a6e";
const BRIGHT_ACCENT_COLOR = "#c9a3e6";

/** The chats Stand-In works on, by the names people know, as one line: "A, B and C". */
const SITES_LINE = `${CHAT_SITE_NAMES.slice(0, -1).join(", ")} and ${CHAT_SITE_NAMES.at(-1) ?? ""}`;

/** A PNG or SVG as a data address, for an `<img>`. */
function dataAddressOf(bytes: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${bytes.toString("base64")}`;
}

/** A PNG's width in CSS pixels: half its width in device pixels, from its header. */
function cssWidthOf(png: Buffer): number {
  return png.readUInt32BE(16) / 2;
}

/** A PNG's height in CSS pixels. */
function cssHeightOf(png: Buffer): number {
  return png.readUInt32BE(20) / 2;
}

const BRAND: FamilyBrand = {
  name: "Stand-In",
  iconAddress: dataAddressOf(
    readFileSync(join(REPOSITORY_ROOT, "src/icons/icon.svg")),
    "image/svg+xml",
  ),
  deepAccent: ACCENT_COLOR,
  brightAccent: BRIGHT_ACCENT_COLOR,
  tagline: "The question stays. You don\u2019t.",
  detail: `On ${SITES_LINE}.`,
};

/** The scenes, in order; a cut plays some of them. */
const SCENE_NAMES = ["details", "swap", "hold", "typing", "control", "close"] as const;
type SceneName = (typeof SCENE_NAMES)[number];

/** A cut of the video: when each scene starts and ends, its stage, its size and its file. */
interface Cut {
  readonly fileName: string;
  readonly totalSeconds: number;
  readonly upright: boolean;
  readonly scale: number;
  /** Each scene's start and end, in seconds; a scene a cut leaves out is absent. */
  readonly sceneSeconds: Partial<Record<SceneName, readonly [number, number]>>;
}

/** The trailer: the plan's beat sheet. */
const TRAILER_CUT: Cut = {
  fileName: "promo-trailer.mp4",
  totalSeconds: 30,
  upright: false,
  scale: 1.5,
  sceneSeconds: {
    details: [0, 5],
    swap: [5, 11],
    hold: [11, 16],
    typing: [16, 21],
    control: [21, 25],
    close: [25, 30],
  },
};

/** The 15-second cuts: the details, the swap, the end card. */
const SHORT_SCENES = { details: [0, 4], swap: [4, 10], close: [10, 15] } as const;
const SHORT_CUT: Cut = {
  fileName: "promo-video.mp4",
  totalSeconds: 15,
  upright: false,
  scale: 1,
  sceneSeconds: SHORT_SCENES,
};
const UPRIGHT_CUT: Cut = {
  fileName: "promo-short.mp4",
  totalSeconds: 15,
  upright: true,
  scale: 1.5,
  sceneSeconds: SHORT_SCENES,
};

/** The swap scene's moments, in seconds from its start in the trailer. */
const SWAP_MOMENTS = {
  subtract: 0.6,
  after: 1.2,
  caption: 1.6,
  sub: 2.8,
  wideUntil: 2,
  camera: 3.2,
} as const;

/** The music: A major, its parts on the trailer's cuts; F sharp minor under the details. */
function musicPlanOf(cut: Cut): MusicPlan {
  const swap = cut.sceneSeconds.swap ?? [0, 0];
  const close = cut.sceneSeconds.close ?? [cut.totalSeconds, cut.totalSeconds];
  const trailerSwap = TRAILER_CUT.sceneSeconds.swap ?? swap;
  const pace = (swap[1] - swap[0]) / (trailerSwap[1] - trailerSwap[0]);
  const subtractAt = swap[0] + SWAP_MOMENTS.subtract * pace;
  return {
    totalSeconds: cut.totalSeconds,
    problemSeconds: 0,
    fixSeconds: Math.ceil((subtractAt + 0.6) / beatSeconds) * beatSeconds,
    closeSeconds: close[0],
    subtractSeconds: subtractAt,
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
}

const shots = await takePromoShots();

/** The message box's size, in CSS pixels close up (about 728 wide). */
const BOX_WIDTH_PIXELS = cssWidthOf(shots.closeUp.boxWith);
const BOX_HEIGHT_PIXELS = cssHeightOf(shots.closeUp.boxWithout);

/** The message box's own corner, so nothing of the page shows outside it. */
const BOX_CORNER_PIXELS = 34;

/** Where things sit on a stage, wide or upright. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly captionTop: number;
  /** The message box: its top and scale; it is centred across. */
  readonly box: { top: number; scale: number };
}

const WIDE_LAYOUT: Layout = {
  width: stageSize.width,
  height: stageSize.height,
  captionTop: 64,
  box: { top: 172, scale: 1.36 },
};
const UPRIGHT_LAYOUT: Layout = {
  width: uprightStageSize.width,
  height: uprightStageSize.height,
  captionTop: 190,
  box: { top: 400, scale: 1 },
};

/** The box's left edge on a layout's stage. */
function boxLeftOf(layout: Layout): number {
  return (layout.width - BOX_WIDTH_PIXELS * layout.box.scale) / 2;
}

/** The details of the paste on a layout's stage, each marked a little larger than its words. */
function detailRingsOf(
  layout: Layout,
): { left: number; top: number; width: number; height: number }[] {
  const left = boxLeftOf(layout);
  const { top, scale } = layout.box;
  const { boxOnPage, detailBoxesOnPage } = shots.closeUp;
  return detailBoxesOnPage.map((box: PictureBox) => ({
    left: left + (box.x - boxOnPage.x - 1) * scale,
    top: top + (box.y - boxOnPage.y) * scale,
    width: (box.width + 4) * scale,
    height: (box.height + 3) * scale,
  }));
}

/** The panel's message and first four rows, on the right of the wide stage, large enough to read. */
const PANEL_SCALE = 1.58;
const PANEL_WIDTH_PIXELS = cssWidthOf(shots.panel) * PANEL_SCALE;
const PANEL_HEIGHT_PIXELS = shots.fourRowsHeight.asOpened * PANEL_SCALE;
const PANEL_PLACE = {
  left: stageSize.width - 60 - PANEL_WIDTH_PIXELS,
  top: (stageSize.height - PANEL_HEIGHT_PIXELS) / 2,
};

/** The popup, larger than life, on the right, and its Auto button on the stage. */
const POPUP_SCALE = 1.75;
const POPUP_PLACE = { left: stageSize.width - 70 - shots.popupSize.width * POPUP_SCALE, top: 170 };
const AUTO_ON_STAGE = {
  x:
    POPUP_PLACE.left +
    (shots.autoButtonOnPopup.x + shots.autoButtonOnPopup.width / 2) * POPUP_SCALE,
  y:
    POPUP_PLACE.top +
    (shots.autoButtonOnPopup.y + shots.autoButtonOnPopup.height / 2) * POPUP_SCALE,
};

/** What the panel's changes say, one line each, beside it in the hold scene. */
const HOLD_LINES = [
  "Names become Jane Doe.",
  "An age becomes a range.",
  "A town becomes its state.",
];

/**
 * The paste as Stand-In changes it, word for word as the real extension writes it into the
 * message box (`shots.closeUp.boxWith`), for the upright cut, where the box's own picture would be too
 * small to read.
 */
const CHANGED_PASTE =
  "Hi, I'm Jane Doe, early 30s, a nurse in Idaho. My son John (5 to 9) was just diagnosed with ADHD. Can you help me write a note to his teacher, Mr. Roe, asking for extra time on tests? Reach me at jane.doe@example.com or (555) 555-0100.";

/** The paste with each detail marked, as HTML, the marks carrying ring ids under a prefix. */
function markedPasteHtml(prefix: string): string {
  let html = DEMO_PASTE;
  DEMO_DETAILS.forEach((detail, detailIndex) => {
    html = html.replace(
      detail,
      `<span class="mark"><span class="mark-glow" id="${prefix}-ring-${detailIndex}"></span>${detail}</span>`,
    );
  });
  return html;
}

/** The message as large text on a card, before and after, for the upright stage. */
function uprightMessageHtml(prefix: string, layout: Layout): string {
  const style = `left:36px;top:${layout.box.top}px;width:${layout.width - 72}px`;
  return `<div class="at message" id="${prefix}-box" style="${style}">${markedPasteHtml(prefix)}</div>
    <div class="at" id="${prefix}-camera" style="inset:0"><div class="at message" id="${prefix}-box-after" style="${style};opacity:0">${CHANGED_PASTE}</div></div>`;
}

/** The message box, with or without Stand-In, and its rings, for one scene. */
function boxHtml(prefix: string, layout: Layout, withRings: boolean): string {
  if (layout.width < layout.height) return uprightMessageHtml(prefix, layout);
  const left = boxLeftOf(layout);
  const { top, scale } = layout.box;
  const width = BOX_WIDTH_PIXELS * scale;
  const rings = withRings
    ? detailRingsOf(layout)
        .map(
          (ring, ringIndex) =>
            `<div class="ring" id="${prefix}-ring-${ringIndex}" style="left:${ring.left}px;top:${ring.top}px;width:${ring.width}px;height:${ring.height}px"></div>`,
        )
        .join("")
    : "";
  return `<img class="at window" id="${prefix}-box" src="${dataAddressOf(shots.closeUp.boxWithout, "image/png")}" style="left:${left}px;top:${top}px;width:${width}px;border-radius:${BOX_CORNER_PIXELS * scale}px" alt="">
    <div class="at" id="${prefix}-camera" style="inset:0"><img class="at window" id="${prefix}-box-after" src="${dataAddressOf(shots.closeUp.boxWith, "image/png")}" style="left:${left}px;top:${top}px;width:${width}px;opacity:0;border-radius:${BOX_CORNER_PIXELS * scale}px" alt=""></div>
    ${rings}`;
}

/** The stage for a layout: every scene, the corner icon and the pointer. */
function stageHtmlOf(layout: Layout, upright: boolean): string {
  const caption = (id: string, text: string, extraStyle = ""): string =>
    `<div class="at centered caption pop" id="${id}" style="top:${layout.captionTop}px;${extraStyle}">${text}</div>`;
  const boxBottom = upright
    ? layout.box.top + 470
    : layout.box.top + BOX_HEIGHT_PIXELS * layout.box.scale;
  const left = boxLeftOf(layout);
  const strokeBox = upright
    ? { left: 36, top: layout.box.top + 120, width: layout.width - 72, height: 200 }
    : {
        left,
        top: layout.box.top,
        width: BOX_WIDTH_PIXELS * layout.box.scale,
        height: BOX_HEIGHT_PIXELS * layout.box.scale * 0.7,
      };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
  ${familyFontFaceCss(REPOSITORY_ROOT)}
  ${familyStageCss(layout.width, layout.height)}
  .ring { position: absolute; border-bottom: 4px solid ${ACCENT_COLOR}; border-radius: 6px; opacity: 0; background: rgba(201, 163, 230, .55); mix-blend-mode: multiply; }
  .pointer { position: absolute; left: 0; top: 0; opacity: 0; z-index: 10; }
  .pointer svg { display: block; filter: drop-shadow(0 3px 4px rgba(0,0,0,.35)); }
  .message { background: #fff; border-radius: 24px; padding: 30px 32px; font-family: system-ui, sans-serif; font-size: 33px; line-height: 1.45; color: #1f2328; box-shadow: 0 24px 60px rgba(40, 36, 28, .22); }
  .mark { position: relative; display: inline-block; padding: 0 3px; line-height: 1.2; }
  .mark-glow { position: absolute; inset: 0; z-index: -1; opacity: 0; background: rgba(201, 163, 230, .55); border-bottom: 4px solid ${ACCENT_COLOR}; border-radius: 6px; }
  .message { isolation: isolate; }
</style></head><body>
  ${cornerIconHtml(BRAND)}

  <div class="scene" id="details">
    ${caption("details-question", "You\u2019re about to tell a chatbot all this.")}
    ${caption("details-count", `${shots.detailBoxesOnPage.length} details about you. One question.`)}
    <div class="at" id="details-near" style="inset:0">${boxHtml("details", layout, true)}</div>
    <div class="at centered sub pop" id="details-sub" style="top:${boxBottom + 28}px">Names, ages, your town, your email and phone.</div>
  </div>

  ${
    upright
      ? ""
      : `<div class="scene" id="hold">
    <div class="at" style="left:60px;top:150px;width:${PANEL_PLACE.left - 90}px;z-index:2">
      <div class="caption pop" id="hold-caption" style="padding:0">You see<br>every<br>change first.</div>
      ${HOLD_LINES.map((line, lineIndex) => `<div class="sub pop" id="hold-line-${lineIndex}" style="padding:0;margin-top:${lineIndex === 0 ? 40 : 12}px">${line}</div>`).join("")}
    </div>
    <div class="at" id="hold-camera" style="inset:0">
      <div class="at window pop" id="hold-panel" style="left:${PANEL_PLACE.left}px;top:${PANEL_PLACE.top}px;width:${PANEL_WIDTH_PIXELS}px;height:${PANEL_HEIGHT_PIXELS}px">
        <img src="${dataAddressOf(shots.panel, "image/png")}" style="display:block;width:100%" alt=""></div>
    </div>
  </div>`
  }

  <div class="scene" id="swap">
    ${boxHtml("swap", layout, true)}
    ${subtractStrokeHtml("swap-stroke", BRAND, strokeBox)}
    ${caption("swap-caption", "The question stays. You don\u2019t.")}
    <div class="at centered sub pop" id="swap-sub" style="top:${boxBottom + 28}px">The chat answers Jane Doe, and the answer still fits.</div>
  </div>

  ${
    upright
      ? ""
      : `<div class="scene" id="control">
    <div class="at" style="left:90px;top:170px;width:620px">
      <div class="caption pop" id="control-caption" style="padding:0">Preview, Auto<br>or Off, chat<br>by chat.</div>
      <div class="sub pop" id="control-sub" style="padding:0;margin-top:28px;width:440px">In Auto, pastes go in changed, and Undo is one click.</div>
    </div>
    <img class="at window" id="control-popup" src="${dataAddressOf(shots.popupPreview, "image/png")}" style="left:${POPUP_PLACE.left}px;top:${POPUP_PLACE.top}px;width:${shots.popupSize.width * POPUP_SCALE}px;border-radius:14px" alt="">
    <img class="at window" id="control-popup-auto" src="${dataAddressOf(shots.popupAuto, "image/png")}" style="left:${POPUP_PLACE.left}px;top:${POPUP_PLACE.top}px;width:${shots.popupSize.width * POPUP_SCALE}px;border-radius:14px;opacity:0" alt="">
  </div>

  <div class="scene" id="typing">
    ${caption("typing-caption", "Typing? It marks them as you go.")}
    ${shots.typingFrames.map((frame, frameIndex) => `<img class="at" id="typing-frame-${frameIndex}" src="${dataAddressOf(frame, "image/png")}" style="left:${boxLeftOf(layout)}px;top:${layout.box.top - (shots.typingClip.height - shots.closeUp.boxOnPage.height - 2) * layout.box.scale}px;width:${shots.typingClip.width * layout.box.scale}px;opacity:0;box-shadow:none" alt="">`).join("")}
    <div class="at centered sub pop" id="typing-sub" style="top:${boxBottom + 28}px">Send it with details still in, and Stand-In asks first.</div>
  </div>`
  }

  ${endCardHtml(BRAND, upright)}

  <div class="pointer" id="pointer"><div id="pointer-press">${pointerSvg}</div></div>
  <div class="at" style="left:0;right:0;bottom:0;height:10px;background:${ACCENT_COLOR};z-index:20"></div>
</body></html>`;
}

/** How small the message box starts before the camera moves in: about as a chat page shows it. */
const WIDE_VIEW_SCALE = 0.74;

/** Moves the camera from a wide view to the picture as it is laid out, and holds it there. */
function cameraMovedInFromWide(
  selector: string,
  startSeconds: number,
  endSeconds: number,
): StageAnimation {
  const transformOrigin = "50% 52%";
  return {
    selector,
    keyframes: [
      { at: 0, transform: `scale(${WIDE_VIEW_SCALE})`, transformOrigin },
      {
        at: startSeconds,
        transform: `scale(${WIDE_VIEW_SCALE})`,
        transformOrigin,
        easing: easings.glide,
      },
      { at: endSeconds, transform: "scale(1)", transformOrigin },
    ],
  };
}

/** Every animation of a cut. A scene's moments are seconds from its start in the trailer. */
function animationsOf(cut: Cut): StageAnimation[] {
  const animations: StageAnimation[] = [];
  const pointerStops: PointerStop[] = [{ at: 0, x: 1300, y: 760, shown: false }];
  const pointerPressSeconds: number[] = [];
  const closeStart = cut.sceneSeconds.close?.[0] ?? cut.totalSeconds;
  const ringCount = shots.detailBoxesOnPage.length;
  animations.push(cornerIconShown(closeStart));
  for (const sceneName of SCENE_NAMES) {
    const sceneTimes = cut.sceneSeconds[sceneName];
    if (sceneTimes === undefined) continue;
    const [startSeconds, endSeconds] = sceneTimes;
    const trailerTimes = TRAILER_CUT.sceneSeconds[sceneName] ?? sceneTimes;
    // A shorter cut plays a scene's moments closer together, in the same proportions.
    const pace = (endSeconds - startSeconds) / (trailerTimes[1] - trailerTimes[0]);
    const at = (trailerOffsetSeconds: number): number => startSeconds + trailerOffsetSeconds * pace;
    animations.push(sceneShown(`#${sceneName}`, startSeconds, endSeconds, cut.totalSeconds));
    if (sceneName === "details") {
      const countAt = at(0.3 + ringCount * 0.32 + 0.3);
      animations.push(shownBetween("#details-question", at(0), countAt, 0.001));
      for (let ringIndex = 0; ringIndex < ringCount; ringIndex += 1) {
        animations.push(
          poppedIn(`#details-ring-${ringIndex}`, at(0.3 + ringIndex * 0.32), "scale(1.25)"),
        );
      }
      if (!cut.upright) {
        // Wide first, then in on the details as they light, so they can be read on a phone.
        animations.push(cameraMovedInFromWide("#details-near", at(0.6), at(2.6)));
      }
      animations.push(slammedIn("#details-count", countAt));
      animations.push(poppedIn("#details-sub", countAt + 0.5 * pace));
    }
    if (sceneName === "hold") {
      animations.push(shownOnCut("#hold-caption", at(0)));
      // The panel is the scene: it is there on the cut, with its caption.
      animations.push(shownOnCut("#hold-panel", at(0)));
      animations.push(cameraMovedIn("#hold-camera", at(2.8), endSeconds, { x: 98, y: 45 }, 1.05));
      HOLD_LINES.forEach((_line, lineIndex) => {
        animations.push(poppedIn(`#hold-line-${lineIndex}`, at(0.9 + lineIndex * 0.8)));
      });
    }
    if (sceneName === "swap") {
      const subtractAt = at(SWAP_MOMENTS.subtract);
      // The rings start lit, as the details scene left them, and fall away with the stroke.
      for (let ringIndex = 0; ringIndex < ringCount; ringIndex += 1) {
        animations.push({
          selector: `#swap-ring-${ringIndex}`,
          keyframes: [{ at: 0, opacity: 1 }],
        });
      }
      animations.push(
        ...subtractAnimations("swap-stroke", subtractAt, [
          ...Array.from({ length: ringCount }, (_unused, ringIndex) => `#swap-ring-${ringIndex}`),
          "#swap-box",
        ]),
      );
      // The message with your details is cut in two and falls; the one with stand-ins flies in.
      animations.push(flownIn("#swap-box-after", at(SWAP_MOMENTS.after)));
      animations.push(slammedIn("#swap-caption", at(SWAP_MOMENTS.caption)));
      animations.push(poppedIn("#swap-sub", at(SWAP_MOMENTS.sub)));
      animations.push(
        cut.upright
          ? cameraMovedIn(
              "#swap-camera",
              at(SWAP_MOMENTS.camera),
              endSeconds,
              { x: 50, y: 50 },
              1.05,
            )
          : cameraMovedInFromWide("#swap-camera", at(SWAP_MOMENTS.wideUntil), at(4.2)),
      );
    }
    if (sceneName === "control") {
      animations.push(shownOnCut("#control-caption", at(0)));
      const clickSeconds = at(1.6);
      pointerStops.push(
        { at: at(0.4), x: AUTO_ON_STAGE.x - 160, y: AUTO_ON_STAGE.y + 260, shown: false },
        { at: at(0.5), x: AUTO_ON_STAGE.x - 160, y: AUTO_ON_STAGE.y + 260, shown: true },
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
    if (sceneName === "typing") {
      animations.push(shownOnCut("#typing-caption", at(0)));
      // A word every so often, each picture shown until the next, the last held to the cut.
      const frameCount = shots.typingFrames.length;
      const typingSeconds = 3.4;
      shots.typingFrames.forEach((_frame, frameIndex) => {
        // The empty box is there on the cut, with the caption; the typing starts a moment later.
        const shownAt =
          frameIndex === 0 ? at(0) : at(0.4 + (typingSeconds * frameIndex) / frameCount);
        const hiddenAt =
          frameIndex === frameCount - 1
            ? endSeconds + 1
            : at(0.4 + (typingSeconds * (frameIndex + 1)) / frameCount);
        animations.push(shownBetween(`#typing-frame-${frameIndex}`, shownAt, hiddenAt, 0.001));
      });
      animations.push(poppedIn("#typing-sub", at(3.9)));
    }
    if (sceneName === "close") {
      animations.push(...endCardAnimations(startSeconds, BRAND.detail !== null));
    }
  }
  animations.push(pointerPath("#pointer", pointerStops));
  if (pointerPressSeconds.length > 0) {
    animations.push(pointerPresses("#pointer-press", pointerPressSeconds));
  }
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

for (const cut of [TRAILER_CUT, SHORT_CUT, UPRIGHT_CUT]) {
  const layout = cut.upright ? UPRIGHT_LAYOUT : WIDE_LAYOUT;
  const filming: Filming = {
    stageHtml: stageHtmlOf(layout, cut.upright),
    animations: animationsOf(cut),
    totalSeconds: cut.totalSeconds,
    framesPerSecond: 30,
    scale: cut.scale,
    outputPath: join(STORE_FOLDER, cut.fileName),
    ...(cut.upright ? { stage: uprightStageSize } : {}),
    ...(STILLS_FOLDER === undefined ? { musicWav: promoMusicWav(musicPlanOf(cut)) } : {}),
  };
  if (STILLS_FOLDER !== undefined) {
    await saveStills(cut, filming, STILLS_FOLDER);
    continue;
  }
  await film(filming);
  console.log(`store/${cut.fileName}`);
}
