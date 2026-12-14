/**
 * Request validation. Controllers parse every query and body with a Zod schema before
 * the service sees it, so services only ever receive well-formed input.
 */
import type { z } from "zod";
import { ProblemError } from "../errors/problem.js";

/** Parses `input` with `schema`, or throws a 400 listing every invalid field. */
export function parseOrThrow<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
): z.output<Schema> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new ProblemError(
    400,
    "invalid_request",
    "Some fields are missing or invalid.",
    result.error.issues.map((issue) => ({
      path: issue.path.join(".") || "(root)",
      message: issue.message,
    })),
  );
}
