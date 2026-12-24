import { beforeEach, describe, expect, it } from "vitest";
import { createIntegrationApp } from "../../../src/testing/integration-app.js";

/** Buyers' contact details stay out of the log, also when saving them goes wrong. */
let api: Awaited<ReturnType<typeof createIntegrationApp>>;
const lines: string[] = [];
beforeEach(async () => {
  lines.length = 0;
  api = await createIntegrationApp({}, (line) => lines.push(line));
  return api.close;
});

const enquiry = {
  showroomId: "deccan-auto",
  variantId: "thar-lx-4wd-at",
  buyerName: "Ravi Teja Kumar",
  phone: "98490 12345",
  message: "Call me after six",
  consent: true,
};
const send = async (key: string, token = "user-token") =>
  api.app.inject({
    method: "POST",
    url: "/v1/enquiries",
    headers: { authorization: `Bearer ${token}`, "idempotency-key": key },
    payload: enquiry,
  });
const expectClean = () => {
  const log = lines.join("");
  expect(log).toContain("request completed"); // it is really the log
  for (const secret of ["Ravi", "98490", "after six", "user-token", "admin-token"]) {
    expect(log).not.toContain(secret);
  }
};

describe("the log", () => {
  it("holds no name, number or message after an enquiry and a search for it", async () => {
    expect((await send("11111111-1111-4111-8111-111111111111")).statusCode).toBe(201);
    for (const q of ["Ravi", "9849012345", "98490%2012345"]) {
      await api.call("support-token", "GET", `/v1/admin/enquiries?q=${q}`);
    }
    expectClean();
  });

  it("holds none either when the database refuses the row", async () => {
    // Postgres puts the whole row in the error's `detail`.
    await api.pool.query(
      "ALTER TABLE enquiries ADD CONSTRAINT test_refuse CHECK (message IS NULL) NOT VALID",
    );
    const refused = await send("22222222-2222-4222-8222-222222222222", "other-token");
    expect(refused.statusCode).toBe(500);
    expect(refused.body).not.toContain("Ravi");
    expect(lines.join("")).toContain("test_refuse"); // still says what went wrong
    expectClean();
  });
});
