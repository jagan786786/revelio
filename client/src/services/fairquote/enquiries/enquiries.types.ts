import type { CloseReason } from "../admin/admin.types";

export const CONTACT_CHANNELS = ["call", "whatsapp", "email"] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

/** What a buyer sends a showroom. Contact details go to the API only, never to browser storage. */
export type NewEnquiry = {
  showroomId: string;
  variantId: string;
  offerId: number | null;
  buyerName: string;
  phone: string;
  preferredContact: ContactChannel;
  message: string | null;
};

export type EnquiryStatus = "new" | "sent" | "closed";

export type Enquiry = {
  id: string;
  showroomId: string;
  showroomName: string;
  variantId: string;
  variantName: string;
  preferredContact: ContactChannel;
  message: string | null;
  status: EnquiryStatus;
  createdAt: string;
  /** The showroom says the buyer bought it there; only the buyer's own answer counts. */
  saleReported: boolean;
  bought: boolean | null;
};

/** Links that open a call, a WhatsApp chat or an email; null when the showroom has none. */
export type ContactLinks = { call: string | null; whatsapp: string | null; email: string | null };

export type EnquiryReceipt = {
  enquiryId: string;
  /** Short reference to quote to the showroom. */
  reference: string;
  showroomName: string;
  links: ContactLinks;
};

/** One page of the admin inbox; `nextAfter` asks for the next one (null on the last). */
export type InboxPage = { enquiries: AdminEnquiry[]; nextAfter: string | null };

/** An enquiry in the admin inbox: with the buyer's contact details, shared with consent. */
export type AdminEnquiry = Enquiry & {
  buyerName: string;
  phone: string;
  consentedAt: string | null;
  statusChangedAt: string | null;
  closeReason: CloseReason | null;
  /** How to pass it on: only what the showroom has confirmed. */
  showroomContact: {
    phone: string;
    whatsapp: string | null;
    email: string | null;
    /** On file, but held back until an admin has confirmed it. */
    unconfirmed: ("email" | "whatsapp")[];
  };
};
