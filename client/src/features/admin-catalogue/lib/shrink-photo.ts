const MOST_BYTES = 400 * 1024;
const MOST_WIDTH = 1280;
const LEAST_WIDTH = 600;
/** The first that is light enough is used. */
const QUALITIES = [0.86, 0.76, 0.64, 0.5];

export type Shrunk = { /** JPEG, as base64. */ image: string; preview: Blob };

export async function readPicture(file: Blob): Promise<ImageBitmap> {
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) throw new Error("This file can’t be read as a photo. Use a JPEG, PNG or WebP.");
  return picture;
}

/** An empty white sheet: behind a picture that is see-through it stays white. */
export function sheetOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const paper = canvas.getContext("2d");
  if (!paper) throw new Error("This browser can’t prepare photos.");
  paper.fillStyle = "#fff";
  paper.fillRect(0, 0, width, height);
  return { canvas, paper };
}

/** As a JPEG no heavier than this. */
export async function toJpeg(canvas: HTMLCanvasElement, mostBytes: number): Promise<Shrunk> {
  for (const quality of QUALITIES) {
    const jpeg = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", quality),
    );
    if (jpeg && jpeg.size <= mostBytes) return { image: await toBase64(jpeg), preview: jpeg };
  }
  throw new Error("This can’t be made light enough. Try another one.");
}

/**
 * A photo from a camera or a website, as we serve it: a JPEG at most 1280 pixels wide. Drawing it again
 * also leaves behind what a camera writes into a file, the place it was taken for one.
 */
export async function shrinkPhoto(file: Blob): Promise<Shrunk> {
  const picture = await readPicture(file);
  const { width, height } = picture;
  const scale = Math.min(1, MOST_WIDTH / Math.max(width, height));
  if (Math.round(width * scale) < LEAST_WIDTH) {
    throw new Error(
      width < LEAST_WIDTH
        ? `This photo is too small: at least ${String(LEAST_WIDTH)} pixels wide.`
        : "This photo is too narrow. Hold the phone sideways.",
    );
  }
  const { canvas, paper } = sheetOf(Math.round(width * scale), Math.round(height * scale));
  paper.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return toJpeg(canvas, MOST_BYTES);
}

const toBase64 = (blob: Blob) =>
  new Promise<string>((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => failed(new Error("This photo couldn’t be read."));
    reader.readAsDataURL(blob);
  });
