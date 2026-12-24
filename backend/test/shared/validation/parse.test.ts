import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ProblemError } from "../../../src/shared/errors/problem.js";
import { parseOrThrow } from "../../../src/shared/validation/parse.js";

const quote = z.object({
  pincode: z.string().regex(/^\d{6}$/, "Six digits."),
  amount: z.coerce.number().int().positive(),
  notes: z.string().optional(),
});

/** The field problems of a failed parse, as the client sees them. */
function fieldErrors(input: unknown) {
  try {
    parseOrThrow(quote, input);
    return expect.unreachable("should have thrown");
  } catch (error) {
    if (!(error instanceof ProblemError)) throw error;
    return error.errors;
  }
}

describe("parseOrThrow", () => {
  it("returns the parsed value when the input is well formed", () => {
    expect(parseOrThrow(quote, { pincode: "500084", amount: 1 })).toEqual({
      pincode: "500084",
      amount: 1,
    });
  });

  it("returns what the schema produced, not what came in", () => {
    expect(parseOrThrow(quote, { pincode: "500084", amount: "25" }).amount).toBe(25);
  });

  it("throws a 400 the error handler knows how to send", () => {
    expect(() => parseOrThrow(quote, {})).toThrow(ProblemError);
    expect(() => parseOrThrow(quote, {})).toThrow("Some fields are missing or invalid.");
    try {
      parseOrThrow(quote, {});
    } catch (error) {
      expect(error).toMatchObject({ status: 400, code: "invalid_request" });
    }
  });

  it("lists every invalid field at once, so the form shows them together", () => {
    expect(fieldErrors({ pincode: "50", amount: -1 })).toEqual([
      { path: "pincode", message: "Six digits." },
      expect.objectContaining({ path: "amount" }),
    ]);
  });

  it("names a missing field", () => {
    expect(fieldErrors({ amount: 1 })).toEqual([expect.objectContaining({ path: "pincode" })]);
  });

  it("points at a nested field with a dotted path", () => {
    const nested = z.object({
      offer: z.object({ charges: z.array(z.object({ code: z.string() })) }),
    });

    try {
      parseOrThrow(nested, { offer: { charges: [{ code: 1 }] } });
    } catch (error) {
      expect((error as ProblemError).errors).toEqual([
        expect.objectContaining({ path: "offer.charges.0.code" }),
      ]);
    }
  });

  it('calls the whole value "(root)" when nothing narrower fits', () => {
    try {
      parseOrThrow(z.string(), 42);
    } catch (error) {
      expect((error as ProblemError).errors).toEqual([expect.objectContaining({ path: "(root)" })]);
    }
  });
});
