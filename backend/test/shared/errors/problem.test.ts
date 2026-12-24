import { describe, expect, it } from "vitest";
import { DomainError, ProblemError, toProblem } from "../../../src/shared/errors/problem.js";

class PriceTooOldError extends DomainError {
  readonly code = "price_too_old";
  readonly status = 409;
}

class BrokenRepositoryError extends DomainError {
  readonly code = "repository_broken";
  readonly status = 500;
}

const REQUEST_ID = "req-7";
const problemFor = (error: unknown) => toProblem(error, REQUEST_ID);

describe("toProblem", () => {
  it("keeps the status, code and message of an error that knows its status", () => {
    const problem = problemFor(new ProblemError(404, "variant_not_found", "No such car."));

    expect(problem).toEqual({
      type: "about:blank",
      status: 404,
      title: "Not Found",
      code: "variant_not_found",
      detail: "No such car.",
      requestId: REQUEST_ID,
    });
  });

  it("passes on the field-level problems of a 400", () => {
    const errors = [{ path: "pincode", message: "Six digits." }];

    expect(
      problemFor(new ProblemError(400, "invalid_request", "Check the fields.", errors)),
    ).toEqual(expect.objectContaining({ status: 400, title: "Bad Request", errors }));
  });

  it("leaves the errors list out when there is none", () => {
    expect(problemFor(new ProblemError(409, "conflict", "Try again."))).not.toHaveProperty(
      "errors",
    );
  });

  it("lets a feature's own error through with its code, so clients can branch on it", () => {
    const problem = problemFor(new PriceTooOldError("This price is out of date."));

    expect(problem).toMatchObject({
      status: 409,
      title: "Conflict",
      code: "price_too_old",
      detail: "This price is out of date.",
    });
  });

  it("names a domain error after its class, which is what the log shows", () => {
    expect(new PriceTooOldError("out of date").name).toBe("PriceTooOldError");
  });

  it("never shows a buyer the message of a domain error that is our fault", () => {
    const problem = problemFor(new BrokenRepositoryError("relation offers does not exist"));

    expect(problem).toMatchObject({
      status: 500,
      code: "internal_error",
      detail: "Something went wrong on our side.",
    });
    expect(JSON.stringify(problem)).not.toContain("relation offers");
  });

  it.each([
    [413, "payload_too_large"],
    [415, "unsupported_media_type"],
    [429, "rate_limited"],
    [400, "invalid_request"],
    [404, "invalid_request"],
  ])("gives Fastify's own %i a code of %s", (statusCode, code) => {
    expect(problemFor(Object.assign(new Error("Body too large"), { statusCode }))).toMatchObject({
      status: statusCode,
      code,
      detail: "Body too large",
    });
  });

  it("treats a 5xx from Fastify as unexpected and says nothing about it", () => {
    const problem = problemFor(
      Object.assign(new Error("connect ECONNREFUSED"), { statusCode: 502 }),
    );

    expect(problem).toMatchObject({ status: 500, code: "internal_error" });
    expect(problem.detail).toBe("Something went wrong on our side.");
  });

  it.each([
    ["a plain error", new Error("boom")],
    ["a thrown string", "boom"],
    ["nothing at all", undefined],
    ["null", null],
    [
      "a database error",
      Object.assign(new Error("syntax error at or near SELECT"), { code: "42601" }),
    ],
  ])("hides %s behind a 500", (_name, error) => {
    expect(problemFor(error)).toEqual({
      type: "about:blank",
      status: 500,
      title: "Internal Server Error",
      code: "internal_error",
      detail: "Something went wrong on our side.",
      requestId: REQUEST_ID,
    });
  });

  it("falls back to a plain title for a status it has no name for", () => {
    expect(problemFor(new ProblemError(418, "teapot", "No coffee.")).title).toBe("Error");
  });

  it("carries the request id, so the log for this failure can be found", () => {
    expect(problemFor(new Error("boom")).requestId).toBe(REQUEST_ID);
  });
});
