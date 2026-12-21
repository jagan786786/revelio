/**
 * MODEL: a buyer asking a showroom to get in touch about a car.
 * Holds personal data (name, phone): it is only ever returned to the buyer who sent it.
 */
export const CONTACT_CHANNELS = ["call", "whatsapp", "email"] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];
export type EnquiryStatus = "new" | "sent" | "closed";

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
}
