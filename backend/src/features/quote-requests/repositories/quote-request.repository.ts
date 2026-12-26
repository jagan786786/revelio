/** REPOSITORY (interface): requests as their buyer has them, and as one showroom has them. */
import type {
  AuditSnapshot,
  DealerRequest,
  DealerRequestDetail,
  EligibleBranch,
  NewRequest,
  Quotation,
  RequestDetail,
  RequestFacts,
  RequestSummary,
  Selection,
} from "../models/quote-request.model.js";
import type { Candidate } from "../engine/request-rules.js";

export type NewQuotation = Quotation & {
  inputHash: string;
  payablePaise: number;
  audit: AuditSnapshot | null;
};

export type Created =
  | { outcome: "created" | "repeated"; id: string; inputHash: string }
  | { outcome: "too_many" }
  | { outcome: "not_eligible" };

export interface QuoteRequestRepository {
  findBranches(variantId: string, pincode: string): Promise<EligibleBranch[]>;

  /** `check` throws if it can't be sent now; a retry of one that was sent isn't checked. */
  create(
    userId: string,
    key: string,
    inputHash: string,
    request: NewRequest,
    check: () => void,
  ): Promise<Created>;
  listMine(userId: string, after: string | null, limit: number): Promise<RequestSummary[]>;
  findMine(userId: string, requestId: string): Promise<RequestDetail | null>;
  /** Null when it isn't theirs. `check` sees the locked request and throws if it can't be done. */
  cancel(
    userId: string,
    requestId: string,
    check: (request: RequestFacts) => void,
  ): Promise<boolean>;
  /**
   * The choice, the consent, the enquiry and its event: all or none. The same choice again returns the
   * first result; another one, null.
   */
  select(
    userId: string,
    requestId: string,
    selection: Selection,
    check: (request: RequestFacts, candidate: Candidate) => void,
  ): Promise<{ enquiryId: string; created: boolean } | "not_found" | "chosen_before">;

  listForBranch(
    userId: string,
    branchId: string,
    after: string | null,
    limit: number,
  ): Promise<DealerRequest[]>;
  findForDealer(userId: string, responseId: string): Promise<DealerRequestDetail | null>;
  addVersion(
    userId: string,
    responseId: string,
    expectedVersion: number,
    quotation: NewQuotation,
    check: (request: RequestFacts) => void,
  ): Promise<{ version: number; created: boolean } | "not_found" | "stale">;
  assign(userId: string, responseId: string, membershipId: string | null): Promise<void>;
}
