/**
 * Make Stand-In's promo videos into `store/`, in the family's plain style: one story a first-time
 * viewer can follow on mute, each scene held as long as its words take to read
 * (`readingSeconds`), one thing moving at a time.
 *
 * - `promo-trailer.mp4`: 30 seconds, 1920x1080, with music (`tools/promo-music.ts`), for the
 *   listing's YouTube video: you ask a chatbot for help; now it knows your name, town and son;
 *   Stand-In swaps them before you send; you still get your answer; the end card.
 * - `promo-video.mp4`: 15 seconds, 1280x720, with music, for X and LinkedIn: the same in three
 *   lines, with a shorter message.
 * - `promo-short.mp4`: the same 15 seconds upright, 1080x1920, for Shorts, Reels and TikTok.
 *
 * What is marked in a message and what it becomes are the extension's own (`src/core/rewrite.ts`).
 * The chat is made up, so no chat site's look, name or mark appears:
 *
 *     node tools/make-promo-videos.ts [--stills <directory>]
 *
 * --stills saves a still each second of every cut and encodes nothing, to check the reading.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { applyChanges, findChanges } from "../src/core/rewrite.ts";
import { beatSeconds, type MusicPlan, promoMusicWav } from "./promo-music.ts";
import {
  cornerIconHtml,
  cornerIconShown,
  easings,
  endCardAnimations,
  endCardHtml,
  type FamilyBrand,
  type Filming,
  familyStageCss,
  film,
  readingSeconds,
  type StageAnimation,
  shownPlainly,
  stageSize,
  stills,
  subtractAnimations,
  subtractStrokeHtml,
  uprightStageSize,
} from "./promo-stage.ts";
import { familyColors, familyFontFaceCss } from "./store-frames.ts";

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

const BRAND: FamilyBrand = {
  name: "Stand-In",
  iconAddress: `data:image/svg+xml;base64,${readFileSync(join(REPOSITORY_ROOT, "src/icons/icon.svg")).toString("base64")}`,
  deepAccent: ACCENT_COLOR,
  brightAccent: BRIGHT_ACCENT_COLOR,
  tagline: "The question stays. You don\u2019t.",
  detail: "Swaps your details before you send.",
};

/** What a cut says, and the message it says it of. */
interface Story {
  readonly message: string;
  /** The line over the message as it is typed, if the cut has one, then once it is sent. */
  readonly asking: string | null;
  readonly told: string;
  readonly swapped: string;
  readonly result: string;
  /** The chatbot's answer to the changed message, or null when the result is a line alone. */
  readonly reply: string | null;
}

/** A cut of the video: its story, when its scenes start, its stage, its size and its file. */
interface Cut {
  readonly fileName: string;
  readonly totalSeconds: number;
  readonly upright: boolean;
  readonly scale: number;
  readonly story: Story;
  /** When the message is sent, the swap starts, the result starts and the end card starts. */
  readonly starts: { told: number; swap: number; result: number; close: number };
  /** When the message starts to be typed, and each word's time. */
  readonly typing: { start: number; secondsPerWord: number };
}

const TRAILER_CUT: Cut = {
  fileName: "promo-trailer.mp4",
  totalSeconds: 30,
  upright: false,
  scale: 1.5,
  story: {
    message: "I'm Maria Gonzalez from Boise. Help me email my son Diego's teacher.",
    asking: "You ask a chatbot for help.",
    told: "Now it knows your name, town and son.",
    swapped: "Stand-In swaps them before you send.",
    result: "You still get your answer.",
    reply: "Hi Jane! Here\u2019s your email.",
  },
  starts: { told: 5, swap: 11.4, result: 19.6, close: 25 },
  typing: { start: 0.4, secondsPerWord: 0.25 },
};

/** The 15-second cuts: the same story in three lines. */
const SHORT_STORY: Story = {
  message: "I'm Maria from Boise.",
  asking: null,
  told: "Chatbots learn who you are.",
  swapped: "Stand-In hides it first.",
  result: "You still get help.",
  reply: null,
};
const SHORT_CUT: Cut = {
  fileName: "promo-video.mp4",
  totalSeconds: 15,
  upright: false,
  scale: 1,
  story: SHORT_STORY,
  starts: { told: 0, swap: 4.6, result: 8, close: 10 },
  typing: { start: 0.3, secondsPerWord: 0.3 },
};
const UPRIGHT_CUT: Cut = {
  ...SHORT_CUT,
  fileName: "promo-short.mp4",
  upright: true,
  scale: 1.5,
};

/** How long after the swap scene's start the blade falls, with the old message still in view. */
const BLADE_AFTER_SECONDS = { trailer: 1.8, short: 0.8 } as const;

/** When a cut's blade falls. */
function bladeSecondsOf(cut: Cut): number {
  const after = cut.story.asking === null ? BLADE_AFTER_SECONDS.short : BLADE_AFTER_SECONDS.trailer;
  return cut.starts.swap + after;
}

/** The music: A major, its parts on the cut's scenes; F sharp minor until the blade. */
function musicPlanOf(cut: Cut): MusicPlan {
  const bladeSeconds = bladeSecondsOf(cut);
  return {
    totalSeconds: cut.totalSeconds,
    problemSeconds: 0,
    fixSeconds: Math.ceil((bladeSeconds + 0.6) / beatSeconds) * beatSeconds,
    closeSeconds: cut.starts.close,
    subtractSeconds: bladeSeconds,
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

/** A stretch of a message: its words, and which of the extension's changes it is, if any. */
interface Stretch {
  readonly text: string;
  readonly changeIndex: number | null;
}

/** A message before and after Stand-In, cut where the extension's own changes are. */
function stretchesOf(message: string): { before: Stretch[]; after: Stretch[] } {
  const changes = [...findChanges(message)].sort(
    (first, second) => first.startIndex - second.startIndex,
  );
  const before: Stretch[] = [];
  const after: Stretch[] = [];
  let copiedUpTo = 0;
  changes.forEach((change, changeIndex) => {
    const kept = { text: message.slice(copiedUpTo, change.startIndex), changeIndex: null };
    before.push(kept, { text: change.original, changeIndex });
    after.push(kept, { text: change.ladder[change.level] ?? change.original, changeIndex });
    copiedUpTo = change.endIndex;
  });
  const rest = { text: message.slice(copiedUpTo), changeIndex: null };
  before.push(rest);
  after.push(rest);
  const written = after.map(({ text }) => text).join("");
  if (written !== applyChanges(message, changes)) throw new Error(`not what it writes: ${written}`);
  return { before, after };
}

/** A message as HTML: each word on its own, each change with a mark, their ids under a prefix. */
function messageHtml(prefix: string, stretches: readonly Stretch[]): string {
  let wordIndex = 0;
  const wordsHtml = (text: string): string =>
    // Each sentence starts a line, so the message keeps its shape when its words are swapped.
    text.replace(/(?<=\.) /g, "\n").replace(/\S+/g, (word) => {
      const html = `<span id="${prefix}-word-${wordIndex}">${word}</span>`;
      wordIndex += 1;
      return html;
    });
  return stretches
    .map(({ text, changeIndex }) =>
      changeIndex === null
        ? wordsHtml(text)
        : `<span class="mark"><span class="mark-glow" id="${prefix}-mark-${changeIndex}"></span>${wordsHtml(text)}</span>`,
    )
    .join("")
    .replace(/\n/g, "<br>");
}

/** How many spans `messageHtml` makes for a message's words. */
function wordSpanCountOf(stretches: readonly Stretch[]): number {
  return stretches.reduce((count, { text }) => count + (text.match(/\S+/g)?.length ?? 0), 0);
}

/** The words a viewer would read in some lines. */
function wordCountOf(...lines: readonly (string | null)[]): number {
  return lines.join(" ").split(/\s+/).filter(Boolean).length;
}

/** The stage of a cut: the message sent as it is, the swap and the answer, and the end card. */
function stageHtmlOf(cut: Cut): string {
  const { story, upright } = cut;
  const { width, height } = upright ? uprightStageSize : stageSize;
  const card = upright
    ? { left: 36, top: 560, width: width - 72, fontSize: 52 }
    : story.asking === null
      ? { left: 190, top: 220, width: 900, fontSize: 72 }
      : { left: 150, top: 180, width: 980, fontSize: 58 };
  const { before, after } = stretchesOf(story.message);
  const caption = (id: string, text: string): string =>
    `<div class="at centered caption" id="${id}" style="top:${upright ? 330 : 56}px;opacity:0">${text}</div>`;
  const message = (id: string, prefix: string, stretches: readonly Stretch[]): string =>
    `<div class="at message" id="${id}">${messageHtml(prefix, stretches)}
      <div class="send" id="${id}-send"><svg viewBox="0 0 24 24" width="40" height="40"><path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div></div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
  ${familyFontFaceCss(REPOSITORY_ROOT)}
  ${familyStageCss(width, height)}
  .caption { font-size: ${upright ? 64 : 55}px; }
  .message { left: ${card.left}px; top: ${card.top}px; width: ${card.width}px; padding: 34px 44px 118px; border-radius: 34px;
    background: #fff; color: #1f2328; font-size: ${card.fontSize}px; font-weight: 500; line-height: 1.4;
    box-shadow: 0 24px 60px rgba(40, 36, 28, .2); isolation: isolate; }
  .message span[id*="-word-"] { position: relative; }
  .mark { position: relative; display: inline-block; line-height: 1.2; }
  .mark-glow { position: absolute; inset: 0 -5px; z-index: -1; opacity: 0; background: rgba(201, 163, 230, .55);
    border-bottom: 5px solid ${ACCENT_COLOR}; border-radius: 8px; }
  .send { position: absolute; right: 30px; bottom: 26px; width: 72px; height: 72px; border-radius: 50%; background: #2c2f36;
    display: grid; place-items: center; }
  .reply { left: ${card.left}px; top: 260px; width: ${card.width}px; display: flex; align-items: center; gap: 28px; }
  .reply i { flex: none; width: 104px; height: 104px; border-radius: 50%; background: ${familyColors.muted}; display: grid; place-items: center; }
  .reply div { background: #fff; color: #1f2328; border-radius: 10px 34px 34px 34px; padding: 34px 44px; font-size: 58px;
    font-weight: 600; line-height: 1.25; box-shadow: 0 24px 60px rgba(40, 36, 28, .2); }
</style></head><body>
  ${cornerIconHtml(BRAND)}
  <div class="scene" id="sent">
    ${story.asking === null ? "" : caption("sent-asking", story.asking)}
    ${caption("sent-told", story.told)}
    ${message("sent-message", "sent", before)}
  </div>
  <div class="scene" id="swap">
    ${caption("swap-caption", story.swapped)}
    ${caption("swap-result", story.result)}
    ${message("swap-before", "old", before)}
    ${message("swap-after", "new", after)}
    ${subtractStrokeHtml("swap-stroke", BRAND, { left: card.left, top: card.top + 20, width: card.width, height: upright ? 200 : 240 })}
  </div>
  <div class="scene" id="answer">
    ${caption("answer-caption", story.result)}
    <div class="at reply" id="answer-reply" style="opacity:0"><i><svg viewBox="0 0 24 24" width="60" height="60" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 8V4M9 13v1.5M15 13v1.5"/></svg></i><div>${story.reply ?? ""}</div></div>
  </div>
  ${endCardHtml(BRAND, upright)}
  <div class="at" style="left:0;right:0;bottom:0;height:10px;background:${ACCENT_COLOR};z-index:20"></div>
</body></html>`;
}

/** Brings an element in softly in place: the one thing that moves at that time. */
function fadedIn(selector: string, atSeconds: number, fromTransform = "none"): StageAnimation {
  return {
    selector,
    keyframes: [
      { at: atSeconds, opacity: 0, transform: fromTransform, easing: easings.settle },
      { at: atSeconds + 0.4, opacity: 1, transform: "none" },
    ],
  };
}

/** Presses a message's send button at a time, after which it is gone. */
function sendPressed(selector: string, atSeconds: number): StageAnimation {
  return {
    selector,
    keyframes: [
      { at: atSeconds - 0.12, opacity: 1, transform: "scale(1)" },
      { at: atSeconds, opacity: 1, transform: "scale(.75)" },
      { at: atSeconds + 0.15, opacity: 0, transform: "scale(.75)" },
    ],
  };
}

/** Every animation of a cut. */
function animationsOf(cut: Cut): StageAnimation[] {
  const { story, starts, typing, totalSeconds } = cut;
  const { before } = stretchesOf(story.message);
  const markCount = before.filter(({ changeIndex }) => changeIndex !== null).length;
  const isShort = story.asking === null;
  const hasReply = story.reply !== null;
  const swapEnds = hasReply ? starts.result : starts.close;
  const bladeSeconds = bladeSecondsOf(cut);
  const typedSeconds = typing.start + wordSpanCountOf(before) * typing.secondsPerWord;
  const animations: StageAnimation[] = [
    cornerIconShown(starts.close),
    shownPlainly("#sent", 0, starts.swap, totalSeconds),
    shownPlainly("#swap", starts.swap, swapEnds, totalSeconds),
    shownPlainly("#sent-told", starts.told, starts.swap, totalSeconds),
    shownPlainly("#swap-caption", starts.swap, starts.result, totalSeconds),
    shownPlainly("#close", starts.close, totalSeconds, totalSeconds),
  ];
  if (story.asking !== null) {
    animations.push(shownPlainly("#sent-asking", 0, starts.told, totalSeconds));
  }
  // The message is typed a word at a time, then sent: the button is pressed and is gone.
  for (let wordIndex = 0; wordIndex < wordSpanCountOf(before); wordIndex += 1) {
    const shownAt = typing.start + wordIndex * typing.secondsPerWord;
    animations.push(shownPlainly(`#sent-word-${wordIndex}`, shownAt, totalSeconds, totalSeconds));
  }
  const sentAt = isShort ? typedSeconds + 0.1 : starts.told - 0.5;
  animations.push(sendPressed("#sent-message-send", sentAt));
  const firstMarkSeconds = isShort ? sentAt + 0.5 : starts.told + 1;
  const secondsPerMark = isShort ? 0.6 : 1;
  for (let markIndex = 0; markIndex < markCount; markIndex += 1) {
    animations.push(
      fadedIn(`#sent-mark-${markIndex}`, firstMarkSeconds + markIndex * secondsPerMark),
      { selector: `#old-mark-${markIndex}`, keyframes: [{ at: 0, opacity: 1 }] },
      fadedIn(`#new-mark-${markIndex}`, bladeSeconds + (isShort ? 1.2 : 2) + markIndex * 0.6),
    );
  }
  animations.push(
    ...subtractAnimations("swap-stroke", bladeSeconds, ["#swap-before"]),
    fadedIn("#swap-after", bladeSeconds + 0.7),
  );
  if (hasReply) {
    // The changed message is sent, and the answer comes.
    animations.push(sendPressed("#swap-after-send", starts.result - 0.5));
    animations.push(
      shownPlainly("#answer", starts.result, starts.close, totalSeconds),
      shownPlainly("#answer-caption", starts.result, starts.close, totalSeconds),
      fadedIn("#answer-reply", starts.result + 0.8, "translateY(20px)"),
    );
  } else {
    animations.push(shownPlainly("#swap-result", starts.result, starts.close, totalSeconds));
  }
  return [...animations, ...endCardAnimations(starts.close, BRAND.detail !== null)];
}

/** Refuse a cut that shows words for less time than a first-time viewer needs to read them. */
function requireTimeToRead({ fileName, story, starts }: Cut): void {
  const swappedWords = stretchesOf(story.message)
    .after.filter(({ changeIndex }) => changeIndex !== null)
    .map(({ text }) => text)
    .join(" ");
  const isShort = story.asking === null;
  const scenes = [
    {
      name: "sent",
      seconds: starts.swap,
      words: wordCountOf(story.asking, story.told, story.message),
    },
    {
      // In a short cut the message is known by now: only the swapped words are new.
      name: "swap",
      seconds: starts.result - starts.swap,
      words: wordCountOf(story.swapped, isShort ? swappedWords : story.message),
    },
    {
      name: "result",
      // A line that changes over the same picture needs no second to look at the picture.
      seconds: starts.close - starts.result + (story.reply === null ? 1 : 0),
      words: wordCountOf(story.result, story.reply),
    },
  ];
  for (const { name, seconds, words } of scenes) {
    const needed = readingSeconds(words);
    if (seconds + 0.001 < needed) {
      throw new Error(`${fileName}: ${name} is ${seconds} s for ${words} words, not ${needed} s`);
    }
  }
}

/** Save a still of each second of a cut, to check that it can be read. */
async function saveStills(cut: Cut, filming: Filming, stillsFolder: string): Promise<void> {
  mkdirSync(stillsFolder, { recursive: true });
  const seconds = Array.from({ length: cut.totalSeconds }, (_unused, second) => second + 0.5);
  const pictures = await stills(filming, seconds);
  pictures.forEach((picture, second) => {
    const name = `${cut.fileName}-${String(second).padStart(2, "0")}.png`;
    writeFileSync(join(stillsFolder, name), picture);
  });
}

for (const cut of [TRAILER_CUT, SHORT_CUT, UPRIGHT_CUT]) {
  requireTimeToRead(cut);
  const filming: Filming = {
    stageHtml: stageHtmlOf(cut),
    animations: animationsOf(cut),
    totalSeconds: cut.totalSeconds,
    framesPerSecond: 30,
    scale: STILLS_FOLDER === undefined ? cut.scale : 1,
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
