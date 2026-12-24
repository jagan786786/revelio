import { describe, expect, it } from "vitest";
import { httpErrors } from "../../../src/shared/errors/http-errors.js";
import { ProblemError, toProblem } from "../../../src/shared/errors/problem.js";

describe("httpErrors", () => {
  it.each([
    ["unauthorized", httpErrors.unauthorized(), 401, "unauthenticated"],
    ["forbidden", httpErrors.forbidden(), 403, "forbidden"],
    ["notFound", httpErrors.notFound(), 404, "not_found"],
    ["tooManyRequests", httpErrors.tooManyRequests(), 429, "rate_limited"],
  ])("%s is a %i with the code %s", (_name, error, status, code) => {
    expect(error).toBeInstanceOf(ProblemError);
    expect(error).toMatchObject({ status, code });
  });

  it("tells an unauthenticated caller what to do, without naming internals", () => {
    expect(httpErrors.unauthorized().message).toBe("Sign in to use this endpoint.");
    expect(httpErrors.forbidden().message).toBe("You don't have access to this endpoint.");
  });

  it("takes a message of its own where one reads better", () => {
    expect(httpErrors.unauthorized("This link has expired.").message).toBe(
      "This link has expired.",
    );
  });

  it("lets a feature say what was not found", () => {
    expect(httpErrors.notFound("variant_not_found", "No such car.")).toMatchObject({
      status: 404,
      code: "variant_not_found",
      message: "No such car.",
    });
  });

  it("needs a code and a reason for a 503, because each has its own cause", () => {
    expect(
      httpErrors.serviceUnavailable("auth_unavailable", "Sign-in isn't configured."),
    ).toMatchObject({
      status: 503,
      code: "auth_unavailable",
      message: "Sign-in isn't configured.",
    });
  });

  it("turns into a problem+json body the error handler can send as is", () => {
    expect(toProblem(httpErrors.tooManyRequests(), "req-1")).toEqual({
      type: "about:blank",
      status: 429,
      title: "Too Many Requests",
      code: "rate_limited",
      detail: "Too many requests. Try again in a minute.",
      requestId: "req-1",
    });
  });
});
