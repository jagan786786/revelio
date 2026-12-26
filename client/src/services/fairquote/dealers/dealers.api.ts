import type { Page } from "../admin/admin.types";
import type { ApiRequest } from "../http/request";
import type {
  BranchReport,
  BranchTeam,
  DealerApplication,
  DealerApplicationInput,
  DealerDecision,
  DealerStatus,
  DealerWorkspace,
  Lead,
  LeadStep,
  LinkableShowroom,
} from "./dealers.types";

type Listed<T> = { data: T[]; nextAfter: string | null };
const branch = (id: string) => `/v1/dealer/branches/${encodeURIComponent(id)}`;
const lead = (id: string) => `/v1/dealer/leads/${encodeURIComponent(id)}`;

export function createDealersApi(request: ApiRequest) {
  return {
    dealerWorkspace: () => request<DealerWorkspace>("/v1/dealer"),

    applyAsDealer: (input: DealerApplicationInput, key: string) =>
      request<{ id: string }>("/v1/dealer-applications", input, {
        headers: { "idempotency-key": key },
      }),

    async findLinkableShowrooms(search: string): Promise<LinkableShowroom[]> {
      const path = `/v1/dealer/showrooms?q=${encodeURIComponent(search)}`;
      return (await request<{ data: LinkableShowroom[] }>(path)).data;
    },

    requestBranch: (showroomId: string, evidenceRef: string) =>
      request<{ id: string }>("/v1/dealer/branches", { showroomId, evidenceRef }),

    joinBranch: (code: string) => request<{ branchId: string }>("/v1/dealer/memberships", { code }),

    branchTeam: (branchId: string) => request<BranchTeam>(`${branch(branchId)}/team`),

    /** The code is in this answer only. */
    inviteToBranch: (branchId: string, invitation: { name: string; role: "manager" | "agent" }) =>
      request<{ id: string; code: string; expiresAt: string }>(
        `${branch(branchId)}/invitations`,
        invitation,
      ),
    withdrawInvitation: (branchId: string, id: string) =>
      request<void>(`${branch(branchId)}/invitations/${encodeURIComponent(id)}`, undefined, {
        method: "DELETE",
      }),
    removeFromBranch: (branchId: string, membershipId: string) =>
      request<void>(`${branch(branchId)}/team/${encodeURIComponent(membershipId)}`, undefined, {
        method: "DELETE",
      }),

    branchReport: (branchId: string, from: string, to: string) =>
      request<BranchReport>(
        `${branch(branchId)}/report?${new URLSearchParams({ from, to }).toString()}`,
      ),

    async listLeads(branchId: string, after: string | null): Promise<Page<Lead, string>> {
      const query = after ? `?after=${encodeURIComponent(after)}` : "";
      const body = await request<Listed<Lead>>(`${branch(branchId)}/leads${query}`);
      return { items: body.data, nextAfter: body.nextAfter };
    },
    getLead: (id: string) => request<Lead>(lead(id)),
    /** CSV, without numbers. Logged. */
    exportLeads: (branchId: string) => request<string>(`${branch(branchId)}/leads/export`),
    /** The buyer's number. Who asked is logged, and the buyer hears that the showroom has it. */
    viewLeadContact: (id: string) => request<{ phone: string }>(`${lead(id)}/contact`, {}),
    progressLead: (id: string, step: LeadStep) => request<Lead>(`${lead(id)}/progress`, { step }),
    assignLead: (id: string, membershipId: string | null) =>
      request<void>(`${lead(id)}/assignee`, { membershipId }, { method: "PUT" }),

    /** dealers:verify */
    async listDealerApplications(
      status: DealerStatus | null,
      after: string | null,
    ): Promise<Page<DealerApplication, string>> {
      const query = new URLSearchParams();
      if (status) query.set("status", status);
      if (after) query.set("after", after);
      const body = await request<Listed<DealerApplication>>(
        `/v1/admin/dealer-applications${query.size > 0 ? `?${query}` : ""}`,
      );
      return { items: body.data, nextAfter: body.nextAfter };
    },
    decideDealer: (id: string, decision: DealerDecision<"approved" | "rejected" | "suspended">) =>
      request<void>(`/v1/admin/dealer-applications/${encodeURIComponent(id)}/decision`, decision),
    decideBranch: (id: string, decision: DealerDecision<"approved" | "rejected">) =>
      request<void>(`/v1/admin/dealer-branches/${encodeURIComponent(id)}/decision`, decision),
  };
}
