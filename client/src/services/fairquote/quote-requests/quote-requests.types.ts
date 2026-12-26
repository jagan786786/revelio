import type { BenefitKind, OfferChargeCode } from "../admin/admin.types";
import type { Assignee } from "../dealers/dealers.types";
import type { ContactChannel } from "../enquiries/enquiries.types";
import type { FairPriceInput } from "../pricing/pricing.types";

/** What a showroom's stock means to a buyer. */
export type Availability =
  | { kind: "in_stock"; confirmedAt: string }
  | { kind: "waiting"; days: number; confirmedAt: string }
  | { kind: "ask" };

export type EligibleBranch = {
  branchId: string;
  showroomId: string;
  showroomName: string;
  area: string;
  distanceKm: number;
  availability: Availability;
};

export type NewQuoteRequest = FairPriceInput & {
  hasExchange: boolean;
  deadline: string;
  branchIds: string[];
};

/** Rupees, like every amount in the app. */
export type Quotation = {
  charges: { code: OfferChargeCode; amount: number }[];
  benefits: { kind: BenefitKind; description: string; value: number; conditions: string | null }[];
  waitingDays: number | null;
  validUntil: string;
};
export type QuotationVersion = Quotation & {
  version: number;
  payable: number;
  createdAt: string;
  /** For the buyer: against the fair price of that day, where we have one. */
  check: { overcharge: number; missing: string[] } | null;
};

export type RequestState = "open" | "closed" | "cancelled" | "chosen";
export type QuoteRequestSummary = FairPriceInput & {
  id: string;
  variantName: string;
  hasExchange: boolean;
  deadline: string;
  createdAt: string;
  state: RequestState;
  asked: number;
  answered: number;
};
export type QuoteRequest = QuoteRequestSummary & {
  chosen: { responseId: string; version: number; consentedAt: string; enquiryId: string } | null;
  branches: {
    id: string;
    showroomId: string;
    showroomName: string;
    area: string;
    available: boolean;
    /** Newest first. */
    versions: QuotationVersion[];
  }[];
};

export type QuoteSelection = {
  responseId: string;
  version: number;
  buyerName: string;
  phone: string;
  preferredContact: ContactChannel;
  message: string | null;
};

/** As the showroom has it: nothing says who the buyer is or who else was asked. */
export type DealerRequest = FairPriceInput & {
  id: string;
  variantName: string;
  hasExchange: boolean;
  deadline: string;
  receivedAt: string;
  state: RequestState | "not_chosen";
  assignedTo: Assignee;
  current: { version: number; payable: number; validUntil: string } | null;
};
export type DealerRequestDetail = DealerRequest & {
  branchId: string;
  versions: QuotationVersion[];
};
