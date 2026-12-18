/**
 * Films a promo video from one HTML page, its "stage" (1280x720 CSS pixels): every animation on
 * the stage is a Web Animation laid out in absolute seconds from the start, all paused, and each
 * frame sets them all to that moment and takes a JPEG of the page, which ffmpeg encodes with the
 * music, if any. So every run shows the same moment in each frame. The family's promo videos are
 * all made this way.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { chromium, type Page } from "playwright";

import {
  familyCallToAction,
  familyClosingLine,
  familyColors,
  familyLine,
  familyName,
} from "./store-frames.ts";

/** The stage's size, in CSS pixels; a video is the stage at a scale. */
export const stageSize = { width: 1280, height: 720 } as const;

/** The upright stage, for 9:16 shorts (Shorts, Reels, TikTok): 1080x1920 at scale 1.5. */
export const uprightStageSize = { width: 720, height: 1280 } as const;

/** One keyframe: a time in seconds from the start, and the CSS properties at that time. */
export type StageKeyframe = { readonly at: number } & Readonly<Record<string, string | number>>;

/** An element of the stage (a CSS selector) and its keyframes, in time order. */
export interface StageAnimation {
  readonly selector: string;
  readonly keyframes: readonly StageKeyframe[];
}

/** What to film: the stage, its animations, its length, the output and its scale. */
export interface Filming {
  readonly stageHtml: string;
  readonly animations: readonly StageAnimation[];
  readonly totalSeconds: number;
  readonly framesPerSecond: number;
  /** Device pixels per stage pixel: 1.5 gives 1920x1080, 1 gives 1280x720. */
  readonly scale: number;
  readonly outputPath: string;
  /** A WAV file to put under the pictures, or none for a silent video. */
  readonly musicWav?: Buffer;
  /** The stage's size, if not the wide `stageSize`: `uprightStageSize` for a short. */
  readonly stage?: { readonly width: number; readonly height: number };
}

/** The easings the scenes use. */
export const easings = {
  settle: "cubic-bezier(.2,.8,.2,1)",
  overshoot: "cubic-bezier(.3,1.45,.5,1)",
  slam: "cubic-bezier(.55,0,.85,.35)",
  glide: "cubic-bezier(.45,0,.2,1)",
} as const;

/** Shows a scene from its cut to the next, settling from a slight zoom. */
export function sceneShown(
  selector: string,
  startSeconds: number,
  endSeconds: number,
  totalSeconds: number,
): StageAnimation {
  const opening: StageKeyframe[] =
    startSeconds > 0 ? [{ at: startSeconds - 0.001, opacity: 0, transform: "scale(1.04)" }] : [];
  const closing: StageKeyframe[] =
    endSeconds < totalSeconds
      ? [
          { at: endSeconds - 0.001, opacity: 1, transform: "scale(1)" },
          { at: endSeconds, opacity: 0, transform: "scale(1)" },
        ]
      : [];
  return {
    selector,
    keyframes: [
      ...opening,
      { at: startSeconds, opacity: 1, transform: "scale(1.04)", easing: easings.settle },
      { at: startSeconds + 0.4, opacity: 1, transform: "scale(1)" },
      ...closing,
    ],
  };
}

/** Pops an element in at a time, from a transform to none. */
export function poppedIn(
  selector: string,
  atSeconds: number,
  fromTransform = "translateY(24px) scale(.96)",
): StageAnimation {
  return {
    selector,
    keyframes: [
      { at: atSeconds, opacity: 0, transform: fromTransform, easing: easings.overshoot },
      { at: atSeconds + 0.3, opacity: 1, transform: "none" },
    ],
  };
}

/** Slams an element down at a time, from large to its size. */
export function slammedIn(selector: string, atSeconds: number): StageAnimation {
  return {
    selector,
    keyframes: [
      { at: atSeconds, opacity: 0, transform: "scale(1.8)", easing: easings.slam },
      { at: atSeconds + 0.15, opacity: 1, transform: "scale(1)" },
    ],
  };
}

/** Shows an element from one time to another, with a short fade each way. */
export function shownBetween(
  selector: string,
  startSeconds: number,
  endSeconds: number,
  fadeSeconds = 0.15,
): StageAnimation {
  return {
    selector,
    keyframes: [
      { at: startSeconds, opacity: 0 },
      { at: startSeconds + fadeSeconds, opacity: 1 },
      { at: endSeconds - fadeSeconds, opacity: 1 },
      { at: endSeconds, opacity: 0 },
    ],
  };
}

/** The pointer, drawn as a vector so it is sharp at any scale. */
export const pointerSvg = `<svg viewBox="0 0 20 28" width="30" height="42" xmlns="http://www.w3.org/2000/svg">
  <path d="M2 2v21l5.5-5.2 3.6 8.2 3.6-1.6-3.6-8.1H18Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/>
</svg>`;

/** A pointer's stop: where its tip is, from a time, and whether it is shown. */
export interface PointerStop {
  readonly at: number;
  readonly x: number;
  readonly y: number;
  readonly shown: boolean;
}

/** Moves the pointer (an element whose top left is its tip) through its stops. */
export function pointerPath(selector: string, stops: readonly PointerStop[]): StageAnimation {
  return {
    selector,
    keyframes: stops.map((stop) => ({
      at: stop.at,
      opacity: stop.shown ? 1 : 0,
      transform: `translate(${stop.x}px, ${stop.y}px)`,
      easing: easings.glide,
    })),
  };
}

/** Presses the pointer (shrinks and restores it) at each time. */
export function pointerPresses(selector: string, pressSeconds: readonly number[]): StageAnimation {
  return {
    selector,
    keyframes: pressSeconds.flatMap((atSeconds) => [
      { at: atSeconds - 0.06, transform: "scale(1)" },
      { at: atSeconds, transform: "scale(.78)" },
      { at: atSeconds + 0.12, transform: "scale(1)" },
    ]),
  };
}

/**
 * The family's brand codes, the same in every trailer and short (the brand guide's "Promo
 * videos"): the icon in the top-left corner from the first frame, the subtract stroke that sweeps
 * the unwanted thing away, and the end card. A viewer who has seen one of the family's videos
 * should know the next one by these before reading a word.
 */
export interface FamilyBrand {
  /** The extension's name. */
  readonly name: string;
  /** Its icon, as a data address. */
  readonly iconAddress: string;
  /** Its deep and bright accents. */
  readonly deepAccent: string;
  readonly brightAccent: string;
  /** Its tagline, the single-minded proposition in a few words. */
  readonly tagline: string;
  /** One more short line for the end card (where it works), or null. */
  readonly detail: string | null;
}

const FAMILY_NAME = familyName;
const FAMILY_LINE = familyLine;
const CALL_TO_ACTION = familyCallToAction;
const CLOSING_LINE = familyClosingLine;
const INK = familyColors.ink;
const MUTED = familyColors.muted;
const CREAM = familyColors.cream;

/** The icon in the top-left corner, over every scene but the end card. */
export function cornerIconHtml(brand: FamilyBrand): string {
  return `<img id="corner-icon" alt="" src="${brand.iconAddress}" style="position:absolute;left:18px;top:14px;
    width:64px;height:64px;z-index:30;opacity:0">`;
}

/** Shows the corner icon from the first frame until the end card. */
export function cornerIconShown(endSeconds: number): StageAnimation {
  return {
    selector: "#corner-icon",
    keyframes: [
      { at: 0, opacity: 1 },
      { at: endSeconds - 0.2, opacity: 1 },
      { at: endSeconds, opacity: 0 },
    ],
  };
}

/**
 * The subtract stroke: a bar in the bright accent, tilted, that sweeps left to right across a box
 * on the stage. Put it inside the scene, over what it removes.
 */
export function subtractStrokeHtml(
  id: string,
  brand: FamilyBrand,
  box: { left: number; top: number; width: number; height: number },
): string {
  const barHeight = Math.max(14, Math.round(box.height * 0.16));
  return `<div id="${id}" style="position:absolute;left:${box.left}px;top:${box.top}px;width:${box.width}px;
    height:${box.height}px;pointer-events:none;z-index:15;overflow:visible">
    <div id="${id}-bar" style="position:absolute;left:-8%;top:${(box.height - barHeight) / 2}px;width:116%;
      height:${barHeight}px;border-radius:${barHeight}px;background:${brand.brightAccent};
      box-shadow:0 0 28px ${brand.brightAccent};transform-origin:left center;transform:rotate(4deg) scaleX(0);opacity:0"></div>
  </div>`;
}

/** How long the subtract takes, in seconds: the stroke draws, then it and what it removes fall away. */
export const subtractSeconds = 0.6;

/**
 * The subtract at a time: the stroke draws across in 0.6 seconds, and each element it removes
 * drops and fades as the stroke passes, then the stroke falls away too.
 *
 * @param id - The stroke's id, as given to `subtractStrokeHtml`.
 * @param atSeconds - When the stroke starts.
 * @param removedSelectors - What falls away, in the order the stroke reaches it.
 */
export function subtractAnimations(
  id: string,
  atSeconds: number,
  removedSelectors: readonly string[],
): StageAnimation[] {
  const stroke: StageAnimation = {
    selector: `#${id}-bar`,
    keyframes: [
      { at: atSeconds, opacity: 1, transform: "rotate(4deg) scaleX(0)", easing: easings.glide },
      { at: atSeconds + subtractSeconds, opacity: 1, transform: "rotate(4deg) scaleX(1)" },
      {
        at: atSeconds + subtractSeconds + 0.05,
        opacity: 1,
        transform: "rotate(4deg) scaleX(1)",
        easing: easings.slam,
      },
      {
        at: atSeconds + subtractSeconds + 0.5,
        opacity: 0,
        transform: "translateY(90px) rotate(4deg) scaleX(1)",
      },
    ],
  };
  const removed = removedSelectors.map((selector, index): StageAnimation => {
    const passSeconds = atSeconds + (subtractSeconds * (index + 1)) / (removedSelectors.length + 1);
    return {
      selector,
      keyframes: [
        { at: passSeconds, opacity: 1, transform: "none", easing: easings.slam },
        { at: passSeconds + 0.45, opacity: 0, transform: "translateY(60px) rotate(5deg)" },
      ],
    };
  });
  return [stroke, ...removed];
}

/**
 * The end card, the same layout in every video of the family: icon, name, tagline, the closing
 * line, an optional detail, the call to action and the endorser line. It sizes itself to the
 * stage, wide or upright.
 */
export function endCardHtml(brand: FamilyBrand, upright = false): string {
  const scale = upright ? 0.92 : 1;
  const size = (pixels: number): string => `${Math.round(pixels * scale)}px`;
  const detailHtml =
    brand.detail === null
      ? ""
      : `<div class="end-pop" id="end-detail" style="margin-top:${size(14)};font-size:${size(22)};font-weight:500;color:${MUTED}">${brand.detail}</div>`;
  return `<div class="scene" id="close" style="background:${CREAM};display:flex;flex-direction:column;
    align-items:center;justify-content:center;text-align:center;padding:0 48px">
    <img class="end-pop" id="end-icon" alt="" src="${brand.iconAddress}" style="width:${size(140)};height:${size(140)}">
    <div class="end-pop" id="end-name" style="font-size:${size(84)};font-weight:800;letter-spacing:-0.03em;line-height:1.05;color:${INK}">${brand.name}</div>
    <div class="end-pop" id="end-tagline" style="margin-top:${size(18)};font-size:${size(upright ? 44 : 40)};font-weight:700;letter-spacing:-0.01em;line-height:1.15;color:${INK}">${brand.tagline}</div>
    <div class="end-pop" id="end-line" style="margin-top:${size(14)};font-size:${size(28)};font-weight:700;color:${brand.deepAccent}">${CLOSING_LINE}</div>
    ${detailHtml}
    <div class="end-pop" id="end-cta" style="margin-top:${size(30)}"><span style="display:inline-block;background:${brand.deepAccent};color:#fff;border-radius:999px;padding:${size(14)} ${size(34)};font-size:${size(28)};font-weight:700">${CALL_TO_ACTION}</span></div>
    <div class="end-pop" id="end-family" style="margin-top:${size(26)};font-size:${size(19)};font-weight:600;color:${MUTED}">A ${FAMILY_NAME} extension \u00b7 ${FAMILY_LINE}</div>
  </div>`;
}

/** The end card's elements arriving, one after another, from a time. */
export function endCardAnimations(startSeconds: number, hasDetail: boolean): StageAnimation[] {
  const order = ["#end-icon", "#end-name", "#end-tagline", "#end-line"];
  if (hasDetail) order.push("#end-detail");
  order.push("#end-cta", "#end-family");
  return order.map((selector, index) =>
    index === 1
      ? slammedIn(selector, startSeconds + 0.2)
      : poppedIn(selector, startSeconds + (index === 0 ? 0.05 : 0.25 + index * 0.35)),
  );
}

/** The CSS every family stage shares: scenes, captions and the end card's hidden start. */
export function familyStageCss(width: number, height: number): string {
  return `* { box-sizing: border-box; }
  body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; background: ${CREAM};
    color: ${INK}; font-family: "Family Inter", sans-serif; }
  .scene { position: absolute; inset: 0; opacity: 0; overflow: hidden; background: ${CREAM}; }
  .at { position: absolute; }
  .centered { left: 0; right: 0; text-align: center; }
  .pop, .end-pop { opacity: 0; }`;
}

/** Lays the animations on the stage page, paused, each over the whole length. */
function layAnimations(animations: readonly StageAnimation[], totalSeconds: number): void {
  for (const { selector, keyframes } of animations) {
    const elements = document.querySelectorAll(selector);
    if (elements.length === 0) throw new Error(`promo-stage: no ${selector} on the stage`);
    const sortedKeyframes = [...keyframes].sort((first, second) => first.at - second.at);
    const webKeyframes: Record<string, string | number>[] = sortedKeyframes.map(
      ({ at, ...properties }) => ({
        ...properties,
        offset: Math.min(1, Math.max(0, at / totalSeconds)),
      }),
    );
    const firstKeyframe = webKeyframes[0];
    const lastKeyframe = webKeyframes.at(-1);
    if (firstKeyframe === undefined || lastKeyframe === undefined) continue;
    const held = [
      ...(Number(firstKeyframe.offset) > 0
        ? [{ ...firstKeyframe, offset: 0, easing: "linear" }]
        : []),
      ...webKeyframes,
      ...(Number(lastKeyframe.offset) < 1 ? [{ ...lastKeyframe, offset: 1 }] : []),
    ];
    for (const element of elements) {
      element.animate(held as Keyframe[], { duration: totalSeconds * 1000, fill: "both" });
    }
  }
  for (const animation of document.getAnimations()) animation.pause();
}

/** Loads the stage into a page, waits for its fonts, and lays its animations, paused. */
async function setUpStage(page: Page, filming: Filming): Promise<void> {
  await page.setContent(filming.stageHtml);
  await page.waitForLoadState("load");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.evaluate(
    ({ animations, totalSeconds, layAnimationsSource }) => {
      // The function is sent as its source, since a page cannot be handed a closure.
      const lay = new Function(`return (${layAnimationsSource})`)() as (
        animationsToLay: unknown,
        seconds: number,
      ) => void;
      lay(animations, totalSeconds);
    },
    {
      animations: filming.animations,
      totalSeconds: filming.totalSeconds,
      layAnimationsSource: layAnimations.toString(),
    },
  );
}

/** Films the stage frame by frame and encodes the video, with its music if it has one. */
export async function film(filming: Filming): Promise<void> {
  const workDirectory = mkdtempSync(path.join(tmpdir(), "promo-stage-"));
  const musicPath = path.join(workDirectory, "music.wav");
  if (filming.musicWav !== undefined) writeFileSync(musicPath, filming.musicWav);
  const browser = await chromium.launch({ channel: "chromium" });
  try {
    const page = await browser.newPage({
      viewport: filming.stage ?? stageSize,
      deviceScaleFactor: filming.scale,
    });
    await setUpStage(page, filming);
    const audioArguments =
      filming.musicWav === undefined
        ? []
        : ["-i", musicPath, "-c:a", "aac", "-b:a", "192k", "-shortest"];
    const encoder = spawn(
      "ffmpeg",
      [
        "-y",
        "-loglevel",
        "error",
        "-f",
        "image2pipe",
        "-c:v",
        "mjpeg",
        "-framerate",
        String(filming.framesPerSecond),
        "-i",
        "-",
        ...audioArguments,
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "18",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        filming.outputPath,
      ],
      { stdio: ["pipe", "inherit", "inherit"] },
    );
    const encoderFinished = new Promise<void>((resolve, reject) => {
      encoder.on("error", reject);
      encoder.on("close", (exitCode) =>
        exitCode === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${exitCode}`)),
      );
    });
    const frameCount = Math.round(filming.totalSeconds * filming.framesPerSecond);
    for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
      const frameMilliseconds = (frameIndex / filming.framesPerSecond) * 1000;
      await page.evaluate((milliseconds) => {
        for (const animation of document.getAnimations()) animation.currentTime = milliseconds;
      }, frameMilliseconds);
      const frame = await page.screenshot({ type: "jpeg", quality: 92 });
      if (!encoder.stdin.write(frame)) {
        await new Promise((resolve) => encoder.stdin.once("drain", resolve));
      }
    }
    encoder.stdin.end();
    await encoderFinished;
  } finally {
    await browser.close();
    rmSync(workDirectory, { recursive: true, force: true });
  }
}

/** Takes stills of the stage at some moments, as PNGs, to check a cut without encoding it. */
export async function stills(
  filming: Filming,
  momentsSeconds: readonly number[],
): Promise<Buffer[]> {
  const browser = await chromium.launch({ channel: "chromium" });
  try {
    const page = await browser.newPage({
      viewport: filming.stage ?? stageSize,
      deviceScaleFactor: 1,
    });
    await setUpStage(page, filming);
    const pictures: Buffer[] = [];
    for (const momentSeconds of momentsSeconds) {
      await page.evaluate((milliseconds) => {
        for (const animation of document.getAnimations()) animation.currentTime = milliseconds;
      }, momentSeconds * 1000);
      pictures.push(await page.screenshot());
    }
    return pictures;
  } finally {
    await browser.close();
  }
}
