/** Staff pass an enquiry on by WhatsApp: what counts is how things are at the click. */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
let id: string;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

const number = (whatsapp: string) =>
  api.pool.query("UPDATE showrooms SET whatsapp = $1 WHERE id = 'deccan-auto'", [whatsapp]);
const confirm = () =>
  api.pool.query(
    `INSERT INTO showroom_whatsapp_checks
       (showroom_id, whatsapp, whatsapp_version, confirmed_how, created_by, confirmed_at)
     SELECT id, whatsapp, whatsapp_version, 'rang them', 'user_admin', now() FROM showrooms
      WHERE id = 'deccan-auto'`,
  );
const write = (token = "support-token") =>
  api.call<{ link: string; code: string }>(
    token,
    "POST",
    `/v1/admin/enquiries/${id}/whatsapp-message`,
  );
const looks = async () =>
  (
    await api.pool.query<{ details: object }>(
      `SELECT details FROM admin_activity
        WHERE action = 'enquiry.contact_viewed' AND entity_id = $1 ORDER BY id`,
      [id],
    )
  ).rows.map(({ details }) => details);

beforeEach(async () => {
  const response = await api.app.inject({
    method: "POST",
    url: "/v1/enquiries",
    headers: { authorization: "Bearer user-token", "idempotency-key": crypto.randomUUID() },
    payload: {
      ...{ showroomId: "deccan-auto", variantId: "thar-lx-4wd-at", consent: true },
      ...{ buyerName: "Priya & Ravi", phone: "9849012345", message: "Call after 6" },
    },
  });
  id = response.json<{ enquiry: { id: string } }>().enquiry.id;
  await number("+919000000001");
  await confirm();
});

describe("an enquiry written to its showroom on WhatsApp", () => {
  it("goes to the confirmed number with everything in it, and is logged", async () => {
    const { status, body } = await write();
    expect(status).toBe(200);
    const link = new URL(body.link);
    expect(link.origin + link.pathname).toBe("https://wa.me/919000000001");
    const text = link.searchParams.get("text");
    for (const part of ["Priya & Ravi", "+919849012345", "Call after 6"]) {
      expect(text).toContain(part);
    }
    expect(await looks()).toEqual([{ via: "whatsapp", to: "+919000000001" }]);
    expect((await write("editor-token")).status).toBe(403);
  });

  it("never goes to a number that was confirmed when the inbox was opened, but no longer is", async () => {
    await number("+919000000002");
    const refused = await write();
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe("whatsapp_not_confirmed");
    expect(JSON.stringify(refused.body)).not.toContain("9849012345");
    expect(await looks()).toEqual([]);
    await confirm();
    expect((await write()).body.link).toContain("wa.me/919000000002?");
  });

  it("isn't written without consent, or once it was passed on or erased", async () => {
    await api.pool.query("UPDATE enquiries SET consented_at = NULL WHERE id = $1", [id]);
    expect((await write()).body.code).toBe("no_consent");
    await api.pool.query(
      "UPDATE enquiries SET consented_at = now(), status = 'sent' WHERE id = $1",
      [id],
    );
    expect((await write()).body.code).toBe("not_waiting");
    await api.pool.query("UPDATE enquiries SET deleted_at = now() WHERE id = $1", [id]);
    expect((await write()).status).toBe(404);
  });
});
