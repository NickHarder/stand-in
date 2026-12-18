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

/** The stage's size, in CSS pixels; a video is the stage at a scale. */
export const stageSize = { width: 1280, height: 720 } as const;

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
      viewport: stageSize,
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
    const page = await browser.newPage({ viewport: stageSize, deviceScaleFactor: 1 });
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
