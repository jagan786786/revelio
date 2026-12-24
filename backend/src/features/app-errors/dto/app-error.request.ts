/**
 * DTO (in): one broken page. An error's text can quote what was on the page, so anything that
 * could be about a person is taken out before it reaches the log: email addresses, long numbers
 * (phones, pincodes) and the part of an address after "?".
 */
import { z } from "zod";

const scrub = (text: string) =>
  text
    .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+\.[^\s@"'<>()]+/g, "[email]")
    .replace(/[?#][^\s:)"']*/g, "")
    .replace(/\d(?:[\s-]?\d){5,}/g, "[number]");

const text = (max: number) =>
  z.string().transform((value) => scrub(value.slice(0, max * 2)).slice(0, max));

export const appErrorBody = z.object({
  message: text(300),
  /** Which page: its path. */
  path: text(200).default(""),
  stack: text(2_000).optional(),
  /** Next.js's name for an error on the app's server, to find it in that log. */
  digest: text(100).optional(),
});
