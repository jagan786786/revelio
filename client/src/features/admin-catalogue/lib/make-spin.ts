import { SPIN_COLUMNS } from "@/services/fairquote";
import { readPicture, sheetOf, toJpeg, type Shrunk } from "./shrink-photo";

const MOST_BYTES = 1536 * 1024;
/** Each picture in the view: enough for the frame it is shown in. */
const WIDE = 800;
const HIGH = 500;
/** From a video: one every 15 degrees of a walk around the car. */
const FROM_VIDEO = 24;
export const LEAST_FRAMES = 12;
export const MOST_FRAMES = 36;

export type Spin = Shrunk & { frames: number };

/** The middle of a picture that fills a frame, as `object-fit: cover` would show it. */
export function coverCrop(width: number, height: number) {
  const scale = Math.max(WIDE / width, HIGH / height);
  const [w, h] = [WIDE / scale, HIGH / scale];
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}
/** In the order a camera numbers them: photo2 before photo10. */
export const inOrder = <T extends { name: string }>(files: readonly T[]): T[] =>
  [...files].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));

/** A 360° view from a video of a walk around the car, or from photos taken all round it. */
export async function makeSpin(files: readonly File[]): Promise<Spin> {
  const [first] = files;
  if (files.length === 1 && first?.type.startsWith("video/")) return fromVideo(first);
  if (files.some(({ type }) => type.startsWith("video/"))) {
    throw new Error("Choose one video, or photos only.");
  }
  if (files.length < LEAST_FRAMES || files.length > MOST_FRAMES) {
    const range = `${String(LEAST_FRAMES)} to ${String(MOST_FRAMES)}`;
    throw new Error(`Choose one video, or ${range} photos taken all round.`);
  }
  const sheet = emptySheet(files.length);
  for (const [at, file] of inOrder(files).entries()) {
    const picture = await readPicture(file);
    sheet.draw(picture, picture.width, picture.height, at);
    picture.close();
  }
  return sheet.finish();
}

async function fromVideo(file: File): Promise<Spin> {
  const video = document.createElement("video");
  const url = URL.createObjectURL(file);
  try {
    Object.assign(video, { muted: true, playsInline: true, preload: "auto", src: url });
    await once(video, "loadeddata", "This video can’t be read. Use an MP4 from your phone.");
    const { videoWidth, videoHeight } = video;
    if (videoWidth < videoHeight) {
      throw new Error("This video is upright. Record it again with the phone held sideways.");
    }
    if (videoWidth < WIDE / 2) throw new Error("This video is too small to be clear.");
    const seconds = await lengthOf(video);
    const sheet = emptySheet(FROM_VIDEO);
    for (let at = 0; at < FROM_VIDEO; at += 1) {
      // The end of the walk is where it began, so the last picture is one step before it.
      await seek(video, (seconds * at) / FROM_VIDEO);
      sheet.draw(video, videoWidth, videoHeight, at);
    }
    return await sheet.finish();
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

/** Some recorders leave the length out; going to "the end" then finds it. */
async function lengthOf(video: HTMLVideoElement): Promise<number> {
  if (!Number.isFinite(video.duration)) await seek(video, 86_400);
  const seconds = Number.isFinite(video.duration) ? video.duration : video.currentTime;
  if (!(seconds > 0)) throw new Error("This video is empty.");
  return seconds;
}

async function seek(video: HTMLVideoElement, to: number): Promise<void> {
  if (video.currentTime === to && video.readyState >= 2) return;
  const there = once(video, "seeked", "This video stopped in the middle.");
  video.currentTime = to;
  await there;
}

const once = (video: HTMLVideoElement, event: string, problem: string) =>
  new Promise<void>((done, failed) => {
    const timer = setTimeout(() => failed(new Error(problem)), 20_000);
    const settle = (finish: () => void) => () => {
      clearTimeout(timer);
      finish();
    };
    video.addEventListener(event, settle(done), { once: true });
    video.addEventListener(
      "error",
      settle(() => failed(new Error(problem))),
      { once: true },
    );
  });

function emptySheet(frames: number) {
  const { canvas, paper } = sheetOf(SPIN_COLUMNS * WIDE, Math.ceil(frames / SPIN_COLUMNS) * HIGH);
  return {
    draw(picture: CanvasImageSource, width: number, height: number, at: number) {
      const { x, y, w, h } = coverCrop(width, height);
      const left = (at % SPIN_COLUMNS) * WIDE;
      const top = Math.floor(at / SPIN_COLUMNS) * HIGH;
      paper.drawImage(picture, x, y, w, h, left, top, WIDE, HIGH);
    },
    finish: async (): Promise<Spin> => ({ ...(await toJpeg(canvas, MOST_BYTES)), frames }),
  };
}
