/**
 * SERVICE: private offers from several showrooms. The buyer's half (ask, compare, choose) and the
 * showroom's half (see its own thread, answer it). Totals and audits are worked out here, never taken
 * from a request.
 */
import { payableOf } from "../../../shared/domain/benefits.js";
import { RetryKeyReusedError } from "../../../shared/errors/idempotency.js";
import { toPage, type Page } from "../../../shared/http/paging.js";
import { contentHash } from "../../../shared/utils/content-hash.js";
import type { Clock } from "../../../shared/utils/time.js";
import {
  assertDeadline,
  assertSelectable,
  assertStandsLongEnough,
  assertTakesAnswers,
  requestState,
} from "../engine/request-rules.js";
import {
  BranchNotEligibleError,
  NotSelectableError,
  QuotationNotValidError,
  QuoteRequestNotFoundError,
  RequestNotOpenError,
  StaleResponseError,
  TooManyRequestsOpenError,
} from "../errors/quote-request.errors.js";
import {
  MAX_OPEN_REQUESTS,
  type DealerRequest,
  type DealerRequestDetail,
  type EligibleBranch,
  type NewRequest,
  type Quotation,
  type QuotationAuditor,
  type RequestDetail,
  type RequestSummary,
  type Selection,
} from "../models/quote-request.model.js";
import type { QuoteRequestRepository } from "../repositories/quote-request.repository.js";

export const PAGE_SIZE = 20;

export class QuoteRequestService {
  constructor(
    private readonly repository: QuoteRequestRepository,
    private readonly auditor: QuotationAuditor,
    private readonly clock: Clock,
    /** Somebody is to be told: the outbox has it. */
    private readonly onEvent: () => void = () => undefined,
  ) {}

  findBranches(variantId: string, pincode: string): Promise<EligibleBranch[]> {
    return this.repository.findBranches(variantId, pincode);
  }

  async ask(
    userId: string,
    key: string,
    request: NewRequest,
  ): Promise<{ request: RequestDetail; created: boolean }> {
    const inputHash = contentHash({ ...request, deadline: request.deadline.toISOString() });
    const made = await this.repository.create(userId, key, inputHash, request, () => {
      assertDeadline(request.deadline, this.clock());
    });
    switch (made.outcome) {
      case "too_many":
        throw new TooManyRequestsOpenError(MAX_OPEN_REQUESTS);
      case "not_eligible":
        throw new BranchNotEligibleError();
      case "created":
      case "repeated":
        if (made.inputHash !== inputHash) throw new RetryKeyReusedError();
        this.onEvent();
        return {
          request: await this.getMine(userId, made.id),
          created: made.outcome === "created",
        };
    }
  }

  async listMine(userId: string, after: string | null): Promise<Page<RequestSummary>> {
    return toPage(await this.repository.listMine(userId, after, PAGE_SIZE + 1), PAGE_SIZE);
  }

  async getMine(userId: string, requestId: string): Promise<RequestDetail> {
    const found = await this.repository.findMine(userId, requestId);
    if (!found) throw new QuoteRequestNotFoundError();
    return found;
  }

  async cancel(userId: string, requestId: string): Promise<void> {
    const done = await this.repository.cancel(userId, requestId, (request) => {
      if (requestState(request, this.clock()) === "chosen") {
        throw new RequestNotOpenError("You already chose a price. Tell the showroom instead.");
      }
    });
    if (!done) throw new QuoteRequestNotFoundError();
  }

  /** The buyer's name and number go to this one showroom, as an enquiry. Once, however often it's sent. */
  async select(
    userId: string,
    requestId: string,
    selection: Selection,
  ): Promise<{ enquiryId: string; created: boolean }> {
    const result = await this.repository.select(
      userId,
      requestId,
      selection,
      (request, candidate) => {
        assertSelectable(request, candidate, selection.version, this.clock());
      },
    );
    if (result === "not_found") throw new QuoteRequestNotFoundError();
    if (result === "chosen_before") {
      throw new NotSelectableError("already_chosen", "You already chose a price for this request.");
    }
    this.onEvent();
    return result;
  }

  async listForBranch(
    userId: string,
    branchId: string,
    after: string | null,
  ): Promise<Page<DealerRequest>> {
    const found = await this.repository.listForBranch(userId, branchId, after, PAGE_SIZE + 1);
    return toPage(found, PAGE_SIZE);
  }

  async getForDealer(userId: string, responseId: string): Promise<DealerRequestDetail> {
    const found = await this.repository.findForDealer(userId, responseId);
    if (!found) throw new QuoteRequestNotFoundError();
    return found;
  }

  async respond(
    userId: string,
    responseId: string,
    expectedVersion: number,
    quotation: Quotation,
  ): Promise<{ request: DealerRequestDetail; created: boolean }> {
    const { variantId, pincode, ownerType, paymentMode } = await this.getForDealer(
      userId,
      responseId,
    );
    const payablePaise = payableOf(quotation.charges, quotation.benefits);
    if (payablePaise < 0) {
      throw new QuotationNotValidError("The discounts are more than the whole price. Check them.");
    }
    const purchase = { variantId, pincode, ownerType, paymentMode };
    const charges = quotation.charges.map(({ code, amount }) => ({ code, amountPaise: amount }));
    const audit = await this.auditor.audit({ ...purchase, charges });
    const result = await this.repository.addVersion(
      userId,
      responseId,
      expectedVersion,
      { ...quotation, inputHash: contentHash(quotation), payablePaise, audit },
      (request) => {
        const now = this.clock();
        assertTakesAnswers(request, now);
        assertStandsLongEnough(quotation.validUntil, request.deadline, now);
      },
    );
    if (result === "not_found") throw new QuoteRequestNotFoundError();
    if (result === "stale") throw new StaleResponseError();
    this.onEvent();
    return { request: await this.getForDealer(userId, responseId), created: result.created };
  }

  async assign(userId: string, responseId: string, membershipId: string | null): Promise<void> {
    await this.repository.assign(userId, responseId, membershipId);
    this.onEvent();
  }
}
