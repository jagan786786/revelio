/** SECOND_PERSON=off, for as long as one person does everything. */
import { beforeAll, expect, it } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";
import { quoteForBuyerKind } from "../../../../src/features/showrooms/testing/quote-body.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp({ SECOND_PERSON: "off" });
  return api.close;
});

it("then an admin can approve a quote and confirm a number they entered", async () => {
  const post = (path: string, body?: object) =>
    api.call<{ id: number }>("admin-token", "POST", `/v1/admin/${path}`, body);
  const quote = await post("showroom-offers", quoteForBuyerKind("company"));
  expect(quote.status, JSON.stringify(quote.body)).toBe(201);
  const approval = { decision: "approved", version: 1, evidenceRef: "file 42" };
  const review = await post(`showroom-offers/${String(quote.body.id)}/reviews`, approval);
  expect(review.status).toBe(201);

  const showroom = {
    ...{ brand: "Mahindra", name: "Alone Motors", address: "1 Kondapur road", area: "Kondapur" },
    ...{ id: "alone", pincode: "500084", phone: "040 2345 6700", whatsapp: "98490 12399" },
  };
  const added = await post("showrooms", showroom);
  expect(added.status, JSON.stringify(added.body)).toBe(201);
  const statement = { whatsapp: "+919849012399", how: "Rang the number on the brand's site" };
  const confirmed = await post("showrooms/alone/whatsapp-check", statement);
  expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(204);
});
