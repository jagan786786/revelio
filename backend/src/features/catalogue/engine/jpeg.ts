/** The start-of-frame markers, which hold the size; C4, C8 and CC are something else. */
const isFrame = (marker: number) =>
  marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);

/**
 * The size of a JPEG, read from its own bytes, or null when it isn't one: what the file is called, or
 * says it is, proves nothing. Everything we serve as a picture has been through here.
 */
export function jpegSize(image: Buffer): { width: number; height: number } | null {
  if (image.length < 4 || image.readUInt16BE(0) !== 0xffd8) return null;
  let at = 2;
  while (at + 9 <= image.length) {
    if (image[at] !== 0xff) return null;
    const marker = image[at + 1] ?? 0;
    if (marker === 0xff) {
      at += 1; // padding
      continue;
    }
    if (isFrame(marker)) {
      const [height, width] = [image.readUInt16BE(at + 5), image.readUInt16BE(at + 7)];
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (marker === 0xda || marker === 0xd9) return null; // the picture, or the end, before a size
    const length = image.readUInt16BE(at + 2);
    if (length < 2) return null;
    at += 2 + length;
  }
  return null;
}
