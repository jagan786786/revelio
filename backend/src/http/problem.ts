/**
 * Errors as RFC 9457 "problem details" (application/problem+json). One shape for every
 * failure, with a stable `code` clients can branch on and a `requestId` to find the log.
 */
import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import type { z } from "zod";
import { FairPriceError } from "../modules/fair-price/errors.js";

export type Problem = {
  type: "about:blank";
  status: number;
  title: string;
  code: string;
  detail: string;
  requestId: string;
  /** Field-level problems for a 400. */
  errors?: { path: string; message: string }[];
};

/** An error that already knows its HTTP status. */
export class ProblemError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    detail: string,
    readonly errors?: Problem["errors"],
  ) {
    super(detail);
    this.name = "ProblemError";
  }
}

const FAIR_PRICE_STATUS: Record<string, number> = {
  variant_not_found: 404,
  pincode_not_served: 404,
  state_not_served: 422,
  price_not_available: 404,
  rule_not_available: 422,
  insurance_not_available: 422,
  price_version_conflict: 409,
  rule_conflict: 500, // our rule data is inconsistent: a bug for us to fix, not the caller
};

const TITLES: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  413: "Content Too Large",
  415: "Unsupported Media Type",
  422: "Unprocessable Content",
  429: "Too Many Requests",
  500: "Internal Server Error",
  503: "Service Unavailable",
};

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

export function toProblem(error: unknown, requestId: string): Problem {
  const problem = (status: number, code: string, detail: string): Problem => ({
    type: "about:blank",
    status,
    title: TITLES[status] ?? "Error",
    code,
    detail,
    requestId,
  });

  if (error instanceof ProblemError) {
    const result = problem(error.status, error.code, error.message);
    return error.errors ? { ...result, errors: error.errors } : result;
  }
  if (error instanceof FairPriceError) {
    const status = FAIR_PRICE_STATUS[error.code] ?? 500;
    return status >= 500
      ? problem(status, "internal_error", "Something went wrong on our side.")
      : problem(status, error.code, error.message);
  }

  // Errors Fastify raises itself: malformed JSON, body too large, rate limited…
  const statusCode = (error as Partial<FastifyError>).statusCode;
  if (typeof statusCode === "number" && statusCode >= 400 && statusCode < 500) {
    const fastifyError = error as FastifyError;
    return problem(statusCode, fastifyCode(statusCode), fastifyError.message);
  }

  // Anything else is unexpected. Never echo its message: it can contain SQL or internals.
  return problem(500, "internal_error", "Something went wrong on our side.");
}

export function sendProblem(
  error: unknown,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  const body = toProblem(error, request.id);
  if (body.status >= 500) {
    request.log.error({ err: error }, "request failed");
  }
  return reply
    .status(body.status)
    .header("content-type", "application/problem+json; charset=utf-8")
    .header("cache-control", "no-store")
    .send(body);
}

function fastifyCode(status: number): string {
  switch (status) {
    case 413:
      return "payload_too_large";
    case 415:
      return "unsupported_media_type";
    case 429:
      return "rate_limited";
    default:
      return "invalid_request";
  }
}
