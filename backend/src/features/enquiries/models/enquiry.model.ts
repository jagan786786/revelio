/**
 * MODEL: a buyer asking a showroom to get in touch about a car.
 * Holds personal data (name, phone), shared only with consent: returned to the buyer who
 * sent it, and to admins (enquiries:manage) who pass it to the showroom.
 */
export const CONTACT_CHANNELS = ["call", "whatsapp", "email"] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];
export const ENQUIRY_STATUSES = ["new", "sent", "closed"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

/**
 * Where an enquiry may go next (STATE MACHINE): new → sent (passed to the showroom) →
 * closed, or new → closed. Closed is final; nothing goes back to new.
 */
export const NEXT_STATUSES: Readonly<Record<EnquiryStatus, readonly EnquiryStatus[]>> =
  Object.freeze({
    new: Object.freeze(["sent", "closed"] as const),
    sent: Object.freeze(["closed"] as const),
    closed: Object.freeze([] as const),
  });

/** The statuses an enquiry may be in to move to `to`. */
export function statusesBefore(to: EnquiryStatus): EnquiryStatus[] {
  return ENQUIRY_STATUSES.filter((from) => NEXT_STATUSES[from].includes(to));
}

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
export type EnquirySummary = Enquiry & { showroomName: string; variantName: string };

/** An enquiry as the admin inbox shows it. */
export type AdminEnquiry = EnquirySummary & {
  consentedAt: string | null;
  statusChangedAt: string | null;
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
};

/** Stored with every status change and delivered to the buyer afterwards (outbox event). */
export const ENQUIRY_STATUS_CHANGED = "enquiry.status_changed";
export type EnquiryStatusChanged = { enquiryId: string; status: EnquiryStatus };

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
