/** What the API takes, at most. */
export const MOST_BYTES = 400 * 1024;
const MOST_WIDTH = 1280;
export const LEAST_WIDTH = 600;
/** The first that is light enough is used. */
const QUALITIES = [0.86, 0.76, 0.64, 0.5];

/**
 * A photo from a camera or a website, as we serve it: a JPEG at most 1280 pixels wide. Drawing it again
 * also leaves behind what a camera writes into a file, the place it was taken for one.
 */
export async function shrinkPhoto(file: Blob): Promise<{ image: string; preview: Blob }> {
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) throw new Error("This file can’t be read as a photo. Use a JPEG, PNG or WebP.");
  const { width, height } = picture;
  if (width < LEAST_WIDTH) {
    throw new Error(`This photo is too small: at least ${String(LEAST_WIDTH)} pixels wide.`);
  }
  const scale = Math.min(1, MOST_WIDTH / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const paper = canvas.getContext("2d");
  if (!paper) throw new Error("This browser can’t prepare photos.");
  paper.fillStyle = "#fff"; // behind a picture that is see-through
  paper.fillRect(0, 0, canvas.width, canvas.height);
  paper.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  for (const quality of QUALITIES) {
    const jpeg = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", quality),
    );
    if (jpeg && jpeg.size <= MOST_BYTES) return { image: await toBase64(jpeg), preview: jpeg };
  }
  throw new Error("This photo can’t be made light enough. Try another one.");
}

const toBase64 = (blob: Blob) =>
  new Promise<string>((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => failed(new Error("This photo couldn’t be read."));
    reader.readAsDataURL(blob);
  });
