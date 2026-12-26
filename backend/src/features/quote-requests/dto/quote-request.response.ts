/** DTO (out): two views that never mix. The buyer's has every price; a showroom's only its own. */
import { availabilityOf } from "../../../shared/domain/stock.js";
import { requestState } from "../engine/request-rules.js";
import type {
  DealerRequest,
  DealerRequestDetail,
  EligibleBranch,
  RequestDetail,
  RequestSummary,
} from "../models/quote-request.model.js";

export const toEligibleJson = ({ stock, ...branch }: EligibleBranch, now: Date) => ({
  ...branch,
  distanceKm: Math.round(branch.distanceKm * 10) / 10,
  availability: availabilityOf(stock, now),
});

export function toRequestJson(request: RequestSummary, now: Date) {
  return {
    id: request.id,
    variantId: request.variantId,
    variantName: request.variantName,
    pincode: request.pincode,
    ownerType: request.ownerType,
    paymentMode: request.paymentMode,
    hasExchange: request.hasExchange,
    deadline: request.deadline.toISOString(),
    createdAt: request.createdAt.toISOString(),
    state: requestState(request, now),
    asked: request.asked,
    answered: request.answered,
  };
}

export function toRequestDetailJson(request: RequestDetail, now: Date) {
  const { selectedId, selectedVersion, consentedAt, enquiryId } = request;
  return {
    ...toRequestJson(request, now),
    chosen: selectedId && {
      responseId: selectedId,
      version: selectedVersion,
      consentedAt: consentedAt?.toISOString(),
      enquiryId,
    },
    branches: request.branches,
  };
}

/** Written out field by field: nothing about the buyer can slip in with a new column. */
export function toDealerRequestJson(request: DealerRequest, now: Date) {
  const state = requestState(request, now);
  return {
    id: request.id,
    variantId: request.variantId,
    variantName: request.variantName,
    pincode: request.pincode,
    ownerType: request.ownerType,
    paymentMode: request.paymentMode,
    hasExchange: request.hasExchange,
    deadline: request.deadline.toISOString(),
    receivedAt: request.receivedAt.toISOString(),
    // Whether it was them. Not who else, nor for how much.
    state: state === "chosen" && request.selectedId !== request.id ? "not_chosen" : state,
    assignedTo: request.assignedTo,
    current: request.current,
  };
}

export const toDealerRequestDetailJson = (request: DealerRequestDetail, now: Date) => ({
  ...toDealerRequestJson(request, now),
  branchId: request.branchId,
  versions: request.versions,
});
