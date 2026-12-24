import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../../../src/testing/http-app.js";

const { start, context } = useHttpApp();

describe("enquiries", () => {
  const enquiry = {
    showroomId: "near-motors",
    variantId: "thar-lx-4wd-at",
    buyerName: "Sai Krishna",
    phone: "98490 12345",
    preferredContact: "whatsapp",
    consent: true,
  };
  const send = (headers: Record<string, string>, payload: unknown = enquiry) =>
    context().app.inject({
      method: "POST",
      url: "/v1/enquiries",
      headers,
      payload: payload as Record<string, unknown>,
    });
  const signedIn = { authorization: "Bearer user-token", "idempotency-key": "click-0001-abcd" };

  it("needs a signed-in buyer and an Idempotency-Key", async () => {
    await start();
    expect((await send({ "idempotency-key": "click-0001-abcd" })).statusCode).toBe(401);
    expect((await send({ authorization: "Bearer user-token" })).statusCode).toBe(400);
  });

  it("stores the enquiry and returns contact links; a retry returns the same one", async () => {
    await start();
    const first = await send(signedIn);
    expect(first.statusCode).toBe(201);
    const body = first.json<{
      enquiry: { id: string; phone: string };
      contactLinks: { call: string; whatsapp: string | null; email: string | null };
    }>();
    expect(body.enquiry.phone).toBe("+919849012345"); // normalised
    expect(body.contactLinks.call).toBe("tel:+914023456700");
    expect(body.contactLinks.whatsapp).toMatch(
      /^https:\/\/wa\.me\/919849012301\?text=Hi%20Near%20Motors/,
    );
    expect(body.contactLinks.email).toBeNull();

    const retry = await send(signedIn);
    expect(retry.statusCode).toBe(200);
    expect(retry.json<{ enquiry: { id: string } }>().enquiry.id).toBe(body.enquiry.id);

    const reused = await send(signedIn, { ...enquiry, buyerName: "Someone Else" });
    expect(reused.statusCode).toBe(422);
  });

  it("lists only my enquiries, privately", async () => {
    await start();
    await send(signedIn);
    await send({ authorization: "Bearer admin-token", "idempotency-key": "click-0002-abcd" });
    const mine = await context().app.inject({
      url: "/v1/enquiries",
      headers: { authorization: "Bearer user-token" },
    });
    expect(mine.statusCode).toBe(200);
    expect(mine.headers["cache-control"]).toBe("private, no-store");
    const data = mine.json<{ data: { showroomName: string; variantName: string }[] }>().data;
    expect(data).toHaveLength(1);
    expect(data[0]?.showroomName).toMatch(/\S/);
    expect(data[0]?.variantName).toMatch(/\S/);
  });

  it("refuses an enquiry sent from another site's page (CSRF)", async () => {
    await start();
    const response = await send({ ...signedIn, origin: "https://evil.example" });
    expect(response.statusCode).toBe(403);
  });

  it("rejects an invalid phone number", async () => {
    await start();
    expect((await send(signedIn, { ...enquiry, phone: "12345" })).statusCode).toBe(400);
  });
});

describe("enquiries without sign-in configured", () => {
  it("answers 503 auth_unavailable, not 404", async () => {
    await start({ verifier: null });
    const response = await context().app.inject({
      method: "POST",
      url: "/v1/enquiries",
      payload: {},
    });
    expect(response.statusCode).toBe(503);
    expect(response.json<{ code: string }>().code).toBe("auth_unavailable");
  });
});
