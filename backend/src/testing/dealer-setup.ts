/** Dealers for integration tests, made the way real ones are: apply, get approved, invite people. */
import { randomUUID } from "node:crypto";
import type { createIntegrationApp } from "./integration-app.js";
import { bearer } from "./test-app.js";

/** What an approver says they looked at. */
export const CHECKED = "GSTIN active on the portal, agreement seen";

type Api = Awaited<ReturnType<typeof createIntegrationApp>>;
type Reply<T> = { status: number; body: T };

/** A POST with an Idempotency-Key. */

export async function postOnce<T = Record<string, unknown>>(
  api: Api,
  token: string,
  path: string,
  body: object,
  key: string = randomUUID(),
): Promise<Reply<T>> {
  const headers = { ...bearer(token), "idempotency-key": key };
  const response = await api.app.inject({ method: "POST", url: path, headers, payload: body });
  return { status: response.statusCode, body: response.json<T>() };
}

export const application = (businessName: string) => ({
  businessName,
  gstin: "36ABCDE1234F1Z1",
  contactName: "Ravi Kumar",
  contactPhone: "040 2345 6702",
  evidenceRef: "https://files.example/dealer/secret-papers",
});

function expectStatus({ status, body }: Reply<unknown>, expected: number): void {
  if (status !== expected) throw new Error(`${String(status)}: ${JSON.stringify(body)}`);
}

/** An approved dealer, with these showrooms approved. Returns the branch ids in that order. */
export async function approvedDealer(
  api: Api,
  owner: string,
  showroomIds: string[],
): Promise<{ dealerId: string; branches: string[] }> {
  const applied = await postOnce<{ id: string }>(
    api,
    owner,
    "/v1/dealer-applications",
    application(`Dealer ${owner}`),
  );
  expectStatus(applied, 201);
  const dealerId = applied.body.id;
  const decision = { decision: "approved", version: 1, checked: CHECKED };
  const path = `/v1/admin/dealer-applications/${dealerId}/decision`;
  expectStatus(await api.call("admin-token", "POST", path, decision), 204);
  const branches: string[] = [];
  for (const showroomId of showroomIds) {
    const body = { showroomId, evidenceRef: "dealer agreement 12" };
    const asked = await api.call<{ id: string }>(owner, "POST", "/v1/dealer/branches", body);
    expectStatus(asked, 201);
    branches.push(asked.body.id);
    const approve = `/v1/admin/dealer-branches/${asked.body.id}/decision`;
    expectStatus(await api.call("admin-token", "POST", approve, decision), 204);
  }
  return { dealerId, branches };
}

/** Invites somebody to a branch, and has them join. Returns their membership there. */
export async function joinBranch(
  api: Api,
  owner: string,
  branchId: string,
  { token, role }: { token: string; role: "manager" | "agent" },
): Promise<string> {
  const base = `/v1/dealer/branches/${branchId}`;
  const invitation = { name: `Person ${token}`, role };
  const made = await api.call<{ code: string }>(owner, "POST", `${base}/invitations`, invitation);
  expectStatus(made, 201);
  const joined = await api.call(token, "POST", "/v1/dealer/memberships", { code: made.body.code });
  expectStatus(joined, 201);
  const team = await api.call<{ members: { membershipId: string; name: string }[] }>(
    owner,
    "GET",
    `${base}/team`,
  );
  const member = team.body.members.find((one) => one.name === invitation.name);
  if (!member) throw new Error("joined, but not on the team");
  return member.membershipId;
}

/** A complete quotation for the Thar. */
export const quotation = (exShowroomPaise: number, validUntil: string, expectedVersion = 0) => ({
  expectedVersion,
  charges: [
    { code: "ex_showroom", amountPaise: exShowroomPaise },
    { code: "road_tax", amountPaise: 2_74_500_00 },
    { code: "registration", amountPaise: 600_00 },
    { code: "insurance", amountPaise: 42_000_00 },
  ],
  benefits: [
    { kind: "cash_discount", description: "Year-end discount", valuePaise: 20_000_00 },
    {
      kind: "exchange_bonus",
      description: "Exchange bonus",
      valuePaise: 25_000_00,
      conditions: "when you trade in a car",
    },
  ],
  waitingDays: 14,
  validUntil,
});
