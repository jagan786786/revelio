import { beforeAll, describe, expect, it } from "vitest";
import { bearer } from "../../../../src/testing/test-app.js";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

let database: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  database = await createIntegrationApp();
  return database.close;
});

const as = (token: string, method: "GET" | "POST" | "PUT" | "PATCH", path: string, body?: object) =>
  database.app.inject({
    method,
    url: path,
    headers: bearer(token),
    ...(body === undefined ? {} : { payload: body }),
  });

type Page = { data: { id: string; buyerName: string }[]; nextAfter: string | null };
async function addEnquiry(userId: string, key: string): Promise<string> {
  const { rows } = await database.pool.query<{ id: string }>(
    `INSERT INTO enquiries (user_id, idempotency_key, showroom_id, variant_id, buyer_name, phone,
                            preferred_contact, consented_at)
     VALUES ($1, $2, 'deccan-auto', 'thar-lx-4wd-at', 'Asha', '+919849012345', 'call', now())
     RETURNING id`,
    [userId, key],
  );
  return rows[0]?.id ?? "";
}

describe("inbox: every enquiry can be reached", () => {
  it("pages through 130 enquiries, some at the same instant, once each", async () => {
    await database.pool.query(
      `INSERT INTO enquiries (user_id, idempotency_key, showroom_id, variant_id, buyer_name, phone,
                              preferred_contact, consented_at, created_at)
       SELECT 'page_' || g, 'page-key-' || g, 'deccan-auto', 'thar-lx-4wd-at', 'Buyer ' || g,
              '+919849012345', 'call', now(), now() - (g / 10) * interval '1 hour'
         FROM generate_series(1, 130) g`,
    );
    const names: string[] = [];
    let after: string | null = null;
    let pages = 0;
    do {
      const path: string = `/v1/admin/enquiries?status=new${after ? `&after=${after}` : ""}`;
      const page: Page = (await as("admin-token", "GET", path)).json<Page>();
      names.push(...page.data.map((enquiry) => enquiry.buyerName));
      after = page.nextAfter;
      pages += 1;
      // One arriving while the admin reads must not repeat or hide any.
      if (pages === 1) await addEnquiry("page_late", "page-key-late");
    } while (after !== null);

    expect(pages).toBe(3);
    expect(names).toHaveLength(130);
    expect(new Set(names).size).toBe(130);
  });

  it("refuses a malformed `after`", async () => {
    const response = await as("admin-token", "GET", "/v1/admin/enquiries?after=abc");
    expect(response.statusCode).toBe(400);
  });
});
