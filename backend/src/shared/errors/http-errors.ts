/**
 * Reusable HTTP errors. Throw one from a controller or middleware; the error handler
 * (shared/plugins/error-handler.ts) turns it into a problem+json reply.
 *
 *   throw httpErrors.unauthorized();
 *   throw httpErrors.serviceUnavailable("auth_unavailable", "Sign-in isn't configured.");
 */
import { ProblemError } from "./problem.js";

export const httpErrors = {
  unauthorized: (detail = "Sign in to use this endpoint.") =>
    new ProblemError(401, "unauthenticated", detail),
  forbidden: (detail = "You don't have access to this endpoint.") =>
    new ProblemError(403, "forbidden", detail),
  notFound: (code = "not_found", detail = "Not found.") => new ProblemError(404, code, detail),
  tooManyRequests: (detail = "Too many requests. Try again in a minute.") =>
    new ProblemError(429, "rate_limited", detail),
  serviceUnavailable: (code: string, detail: string) => new ProblemError(503, code, detail),
} as const;
