/**
 * MODEL: a buyer asking a showroom to get in touch about a car.
 * Holds personal data (name, phone), shared only with consent: returned to the buyer who
 * sent it, and to admins (enquiries:manage) who pass it to the showroom.
 */
import type { ContactChannel } from "../../../shared/domain/contact.js";

export { CONTACT_CHANNELS } from "../../../shared/domain/contact.js";
export const ENQUIRY_STATUSES = ["new", "sent", "closed"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

/**
 * Where an enquiry may go next (STATE MACHINE): new → sent (passed to the showroom) →
 * closed, or new → closed. Closed by mistake → reopened as new.
 */
export const NEXT_STATUSES: Readonly<Record<EnquiryStatus, readonly EnquiryStatus[]>> =
  Object.freeze({
    new: Object.freeze(["sent", "closed"] as const),
    sent: Object.freeze(["closed"] as const),
    closed: Object.freeze(["new"] as const),
  });

/** The statuses an enquiry may be in to move to `to`. */
export function statusesBefore(to: EnquiryStatus): EnquiryStatus[] {
  return ENQUIRY_STATUSES.filter((from) => NEXT_STATUSES[from].includes(to));
}

export const CLOSE_REASONS = [
  "bought",
  "not_interested",
  "no_answer",
  "duplicate",
  "other",
] as const;
export type CloseReason = (typeof CLOSE_REASONS)[number];

export type NewEnquiry = {
  userId: string;
  idempotencyKey: string;
  showroomId: string;
  variantId: string;
  offerId: number | null;
  buyerName: string;
  phone: string;
  preferredContact: ContactChannel;
  message: string | null;
};

export type Enquiry = Omit<NewEnquiry, "userId" | "idempotencyKey"> & {
  id: string;
  status: EnquiryStatus;
  createdAt: string;
};

/** An enquiry as the buyer's list shows it: with the showroom's and the car's names. */
export type EnquirySummary = Enquiry & {
  showroomName: string;
  variantName: string;
  /** The showroom says they bought it there. */
  saleReportedAt: string | null;
  /** What the buyer said about that; null until they do. */
  purchaseAnswer: boolean | null;
};

/** An enquiry as the admin inbox shows it. */
export type AdminEnquiry = EnquirySummary & {
  consentedAt: string | null;
  statusChangedAt: string | null;
  closeReason: CloseReason | null;
  /** We tried to email it to the showroom and it didn't arrive. It isn't tried again. */
  showroomEmailFailed: boolean;
  /** It was given to the team: it is never emailed by itself any more. */
  leftToTeam: boolean;
  /** How to pass it on, without leaving the inbox. */
  showroomContact: {
    phone: string;
    whatsapp: string | null;
    email: string | null;
    /** The showroom has read out the code we sent to that address. */
    emailConfirmed: boolean;
    whatsappConfirmed: boolean;
  };
};

export type InboxFilter = {
  status: EnquiryStatus | null;
  /** Part of a buyer's name or number, or the start of an enquiry's reference. */
  search: string | null;
  showroomId: string | null;
};

export type StatusMove = {
  to: EnquiryStatus;
  from: EnquiryStatus[];
  closeReason: CloseReason | null;
  /** The staff member: a Clerk user id. */
  by: string;
  /** Set when it was passed on without anyone doing it. */
  via?: "email" | "portal";
};

/** What came of trying to email an enquiry to its showroom. */
export type ForwardingOutcome = "sent" | "not_delivered" | "not_tried";

export type EnquiryNote = { id: number; body: string; by: string; at: Date };
export type EnquiryEvent = {
  id: number;
  action: string;
  by: string;
  at: Date;
  details: Record<string, unknown>;
};
/** Everything staff see about one enquiry: notes and what happened, oldest first. */
export type EnquiryDetail = {
  enquiry: AdminEnquiry;
  notes: EnquiryNote[];
  events: EnquiryEvent[];
};

/** One page of the admin inbox. */
export type InboxPage = {
  enquiries: AdminEnquiry[];
  /** Pass it back as `after` to get the next page; null on the last one. */
  nextAfter: string | null;
};

/** The outcome of moving an enquiry on. */
export type StatusChangeResult =
  | { outcome: "changed"; enquiry: AdminEnquiry; userId: string }
  | { outcome: "not_found" }
  | { outcome: "not_allowed"; current: EnquiryStatus };

/** Told to the buyer when an admin moves their enquiry on. */
export type EnquiryStatusChange = {
  enquiryId: string;
  userId: string;
  status: EnquiryStatus;
  showroomName: string;
  variantName: string;
  /** Tells two moves to the same status apart (closed, reopened, closed again). */
  changedAt?: string | undefined;
};

/** Stored with every new enquiry; the team is alerted afterwards (outbox event). */
export const ENQUIRY_CREATED = "enquiry.created";
export type EnquiryCreated = { enquiryId: string };

/** Stored with every status change and delivered to the buyer afterwards (outbox event). */
export const ENQUIRY_STATUS_CHANGED = "enquiry.status_changed";
export type EnquiryStatusChanged = {
  enquiryId: string;
  status: EnquiryStatus;
  /** Missing on events stored before December 2026's release. */
  changedAt?: string | undefined;
};

/** What creating returns: the enquiry, whether this call made it, and how to reach them. */
export type EnquiryReceipt = {
  enquiry: Enquiry;
  /** False when the same Idempotency-Key was sent before: nothing new was stored. */
  created: boolean;
  contact: ShowroomContact;
};

// --- PORTS ----------------------------------------------------------------------------------

/** How to reach a showroom about a car (met by the showrooms feature). */
export type ShowroomContact = {
  showroomId: string;
  showroomName: string;
  variantName: string;
  phone: string;
  whatsapp: string | null;
  email: string | null;
};
export interface ShowroomDirectory {
  /** Null when there is no such active showroom; throws if it doesn't sell the car. */
  findContact(showroomId: string, variantId: string): Promise<ShowroomContact | null>;
}

/**
 * Told about every new enquiry (OBSERVER). Today it only logs; forwarding to the showroom by
 * email, SMS or a dealer portal is a new implementation of this interface.
 */
export interface EnquiryNotifier {
  enquiryCreated(enquiry: Enquiry, contact: ShowroomContact): Promise<void>;
  enquiryStatusChanged(change: EnquiryStatusChange): Promise<void>;
}
