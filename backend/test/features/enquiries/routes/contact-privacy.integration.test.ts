import { beforeAll, describe, expect, it } from "vitest";
import { PostgresEnquiryRepository } from "../../../../src/features/enquiries/index.js";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp({ ENQUIRY_KEEP_DAYS: "90" });
  return api.close;
});

type Problem = { code: string; detail: string };
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const post = <T = Problem & { id: number }>(path: string, body: object = {}) =>
  api.call<T>("admin-token", "POST", `/v1/admin/${path}`, body);
describe("buyers' details", () => {
  const send = async (key: string) =>
    (
      await api.app.inject({
        method: "POST",
        url: "/v1/enquiries",
        headers: { authorization: "Bearer user-token", "idempotency-key": key },
        payload: {
          showroomId: "metro-motors",
          variantId: "thar-lx-4wd-at",
          buyerName: "Priya",
          phone: "9849012345",
          preferredContact: "call",
          message: "Call after 6",
          consent: true,
        },
      })
    ).json<{ enquiry: { id: string } }>().enquiry.id;

  it("shows a number only when asked for, and logs who asked", async () => {
    const id = await send("11111111-1111-4111-8111-111111111111");
    const inbox = await api.call<{ data: { phone: string }[] }>(
      "support-token",
      "GET",
      "/v1/admin/enquiries",
    );
    expect(inbox.body.data[0]?.phone).toBe("+91••••••2345");

    const path = `/v1/admin/enquiries/${id}/contact`;
    expect((await api.call("editor-token", "POST", path)).status).toBe(403);
    expect((await api.call("support-token", "POST", path)).body).toEqual({
      phone: "+919849012345",
    });
    const { rows } = await api.pool.query(
      `SELECT created_by FROM admin_activity WHERE action = 'enquiry.contact_viewed'`,
    );
    expect(rows).toEqual([{ created_by: "user_support" }]);
  });

  it("doesn't tell the buyer a status the enquiry has left", async () => {
    const id = await send("55555555-5555-4555-8555-555555555555");
    const move = (body: object) =>
      api.call<{ statusChangedAt: string }>(
        "admin-token",
        "PATCH",
        `/v1/admin/enquiries/${id}`,
        body,
      );
    const sent = (await move({ status: "sent" })).body.statusChangedAt;
    const closed = (await move({ status: "closed", reason: "bought" })).body.statusChangedAt;
    const enquiries = new PostgresEnquiryRepository(api.pool);
    const event = { enquiryId: id };
    // The "sent" event retried after the enquiry was closed.
    expect(
      await enquiries.findStatusChange({ ...event, status: "sent", changedAt: sent }),
    ).toBeNull();
    expect(
      await enquiries.findStatusChange({ ...event, status: "closed", changedAt: closed }),
    ).toMatchObject({ status: "closed" });
  });

  it("blanks only enquiries closed longer ago than the limit, with their notes", async () => {
    const [old, recent, open] = [
      await send("22222222-2222-4222-8222-222222222222"),
      await send("33333333-3333-4333-8333-333333333333"),
      await send("44444444-4444-4444-8444-444444444444"),
    ];
    await post(`enquiries/${old}/notes`, { body: "Rang twice" });
    await api.pool.query(
      `UPDATE enquiries SET status = 'closed', status_changed_at = now() - make_interval(days =>
              CASE WHEN id = $1 THEN 91 ELSE 89 END) WHERE id IN ($1, $2)`,
      [old, recent],
    );
    await api.pool.query(
      `UPDATE enquiries SET created_at = now() - interval '200 days' WHERE id = $1`,
      [open],
    );
    expect(await api.blankOldEnquiries()).toBe(1);
    expect(await api.blankOldEnquiries()).toBe(0);
    const { rows } = await api.pool.query(
      `SELECT e.id, e.phone, n.body FROM enquiries e LEFT JOIN enquiry_notes n ON n.enquiry_id = e.id
        WHERE e.phone IS NULL`,
    );
    expect(rows).toEqual([{ id: old, phone: null, body: null }]);
  });
});
