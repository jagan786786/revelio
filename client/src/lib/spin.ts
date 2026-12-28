import { SPIN_COLUMNS } from "@/services/fairquote";

/** The picture at this many steps from the first; round and round, both ways. */
export const frameAt = (step: number, frames: number) => ((step % frames) + frames) % frames;

/**
 * How to place the one large picture behind a window that shows one of those in it: how large it is
 * against the window, and how far it is moved, both in percent.
 */
export function placeSheet(frame: number, frames: number) {
  const rows = Math.ceil(frames / SPIN_COLUMNS);
  const column = frame % SPIN_COLUMNS;
  const row = Math.floor(frame / SPIN_COLUMNS);
  return {
    width: `${String(SPIN_COLUMNS * 100)}%`,
    height: `${String(rows * 100)}%`,
    transform: `translate(-${String((column * 100) / SPIN_COLUMNS)}%, -${String((row * 100) / rows)}%)`,
  };
}
