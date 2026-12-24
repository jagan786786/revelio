/**
 * DTO (in): one broken page. An error's text can quote anything that was on the page, and no
 * filter finds every name, so no free text is taken at all: only values of a known form, which say
 * where it broke. Together with the released code that is enough to find it.
 */
import { z } from "zod";

/** The kinds JavaScript, browsers and React have. Anything else is an "Error". */
const KINDS = [
  "Error",
  "TypeError",
  "ReferenceError",
  "RangeError",
  "SyntaxError",
  "URIError",
  "EvalError",
  "AggregateError",
  "ChunkLoadError",
  "NetworkError",
  "SecurityError",
  "QuotaExceededError",
  "NotFoundError",
  "InvalidStateError",
  "FairQuoteApiError",
] as const;

/** A place in our own built code: "_next/static/chunks/0ab1c.js:1:2345". */
const PLACE = /^_next\/static\/[\w./~-]{1,150}\.js:\d{1,7}:\d{1,7}$/;
/** One of our pages: words and dashes, no digits, so no reference or number. */
const PAGE = /^\/(?:[a-z-]{1,30}(?:\/[a-z-]{1,30}){0,3})?$/;

export const appErrorBody = z.object({
  kind: z.enum(KINDS).catch("Error"),
  page: z.string().regex(PAGE).catch("other"),
  /** Where in our code, innermost first. Places in anything else are left out. */
  places: z
    .array(z.unknown())
    .max(50)
    .catch([])
    .transform((all) =>
      all.filter((one): one is string => typeof one === "string" && PLACE.test(one)).slice(0, 10),
    ),
  /** React's number for what went wrong (react.dev/errors). */
  reactCode: z.number().int().min(1).max(9_999).optional().catch(undefined),
  /** Next.js's name for an error on the app's server, to find it in that log. */
  digest: z
    .string()
    .regex(/^\d{1,10}(@E\d{1,4})?$/)
    // A 32-bit number, so never a mobile number (those start at 6,000,000,000).
    .refine((digest) => Number(digest.split("@")[0]) < 2 ** 32)
    .optional()
    .catch(undefined),
});
