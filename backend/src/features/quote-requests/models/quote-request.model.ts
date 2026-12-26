/**
 * MODEL: a buyer asks a few showrooms for their best price without saying who they are. Each showroom
 * has a thread of its own (request_branches), whose id is the only one it ever sees; its answers are
 * numbered versions that never change. The buyer alone sees them side by side, and picks one: only
 * then does that showroom get a name and a number, as an ordinary enquiry.
 */
import type { Benefit, Charge } from "../../../shared/domain/benefits.js";
import type { ContactChannel } from "../../../shared/domain/contact.js";
import type { OwnerType, PaymentMode } from "../../../shared/domain/purchase.js";
import type { StockCount } from "../../../shared/domain/stock.js";
import type { IsoDate } from "../../../shared/utils/types.js";

export const MAX_BRANCHES = 5;
/** Unanswered questions one buyer can have out at a time: showrooms spend time on each. */
export const MAX_OPEN_REQUESTS = 5;

export type Purchase = {
  variantId: string;
  pincode: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
};
export type NewRequest = Purchase & {
  hasExchange: boolean;
  deadline: Date;
  branchIds: string[];
};

/** What a request's state is worked out from (engine/request-rules.ts). */
export type RequestFacts = {
  deadline: Date;
  cancelledAt: Date | null;
  selectedId: string | null;
};
export const REQUEST_STATES = ["open", "closed", "cancelled", "chosen"] as const;
export type RequestState = (typeof REQUEST_STATES)[number];

/** A showroom that can be asked. */
export type EligibleBranch = {
  branchId: string;
  showroomId: string;
  showroomName: string;
  area: string;
  distanceKm: number;
  stock: StockCount | null;
};

export type Quotation = {
  charges: Charge[];
  benefits: Benefit[];
  waitingDays: number | null;
  validUntil: IsoDate;
};
/** As it is stored and sent: amounts in fields ending in Paise. */
export type QuotationVersion = {
  version: number;
  charges: { code: string; amountPaise: number }[];
  benefits: { kind: string; description: string; valuePaise: number; conditions: string | null }[];
  waitingDays: number | null;
  validUntil: IsoDate;
  payablePaise: number;
  createdAt: string;
};
/** Against the fair price of the day it was given; null where we have no price. For the buyer. */
export type AuditSnapshot = Record<string, unknown>;

export type RequestSummary = RequestFacts &
  Purchase & {
    id: string;
    variantName: string;
    hasExchange: boolean;
    createdAt: Date;
    asked: number;
    answered: number;
  };
export type RequestDetail = RequestSummary & {
  selectedVersion: number | null;
  consentedAt: Date | null;
  enquiryId: string | null;
  branches: {
    id: string;
    showroomId: string;
    showroomName: string;
    area: string;
    /** False once the showroom isn't on FairQuote any more: its price can't be chosen. */
    available: boolean;
    /** Newest first; empty until they answer. */
    versions: (QuotationVersion & { audit: AuditSnapshot | null })[];
  }[];
};

export type Selection = {
  /** The showroom's thread. */
  responseId: string;
  version: number;
  buyerName: string;
  phone: string;
  preferredContact: ContactChannel;
  message: string | null;
};

/** What a showroom sees: the car, the area and how it's bought. Never who, nor who else was asked. */
export type DealerRequest = RequestFacts &
  Purchase & {
    /** The thread's id, not the request's: two showrooms can't tell that they were asked together. */
    id: string;
    variantName: string;
    hasExchange: boolean;
    receivedAt: Date;
    assignedTo: { membershipId: string; name: string | null } | null;
    current: { version: number; payablePaise: number; validUntil: IsoDate } | null;
  };
export type DealerRequestDetail = DealerRequest & {
  branchId: string;
  versions: QuotationVersion[];
};

/** Outbox events: ids only. */
export const QUOTE_REQUESTED = "quote_request.sent";
export type QuoteRequested = { requestId: string };
export const QUOTE_ANSWERED = "quote_request.answered";
export type QuoteAnswered = { responseId: string; version: number };

export type AnswerNews = {
  userId: string;
  requestId: string;
  showroomName: string;
  variantName: string;
};
export type InvitedBranch = { branchId: string; responseId: string; variantName: string };

// --- PORTS ----------------------------------------------------------------------------------

/** Checks a quotation against the fair price (met by quote-audit; container.ts). */
export interface QuotationAuditor {
  audit(
    purchase: Purchase & { charges: { code: string; amountPaise: number }[] },
  ): Promise<AuditSnapshot | null>;
}
