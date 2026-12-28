/** The start and the end of a JPEG of this size, with nothing to see in between. */
export function emptyJpeg(width: number, height: number, bytes = 200): Buffer {
  const app0 = [0xff, 0xe0, 0x00, 0x04, 0x00, 0x00];
  const frame = Buffer.from([0xff, 0xc0, 0x00, 0x0b, 0x08, 0, 0, 0, 0, 0x01, 0x01, 0x11, 0x00]);
  frame.writeUInt16BE(height, 5);
  frame.writeUInt16BE(width, 7);
  return Buffer.concat([
    ...[Buffer.from([0xff, 0xd8, ...app0]), frame, Buffer.alloc(bytes), Buffer.from([0xff, 0xd9])],
  ]);
}
