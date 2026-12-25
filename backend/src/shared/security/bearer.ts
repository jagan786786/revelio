/** A secret token in "Authorization: Bearer …", for callers that aren't people. */
import { createHash, timingSafeEqual } from "node:crypto";

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Compared in constant time, so that the answer's speed says nothing about the token. */
export const hasBearer = (authorization: string | undefined, token: string): boolean =>
  timingSafeEqual(digest(authorization ?? ""), digest(`Bearer ${token}`));
