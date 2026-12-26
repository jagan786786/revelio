/**
 * MODEL: in-app notifications and what a buyer wants to be told about.
 * Plain data, no I/O. Delivery today is in-app; email or WhatsApp would be another
 * implementation of the same events (see NotificationService).
 */
import type { Paise } from "../../../shared/utils/money.js";

export type NotificationPreferences = {
  /** New showroom quotes (and lower prices) near a car they priced. */
  priceDrops: boolean;
  /** An admin passed on or closed their enquiry. */
  enquiryUpdates: boolean;
  weeklyDigest: boolean;
  whatsappTips: boolean;
};

export const DEFAULT_PREFERENCES: Readonly<NotificationPreferences> = Object.freeze({
  priceDrops: true,
  enquiryUpdates: true,
  weeklyDigest: false,
  whatsappTips: false,
});

export type NotificationKind =
  | "enquiry_update"
  | "new_quote"
  | "price_report"
  | "lower_price"
  // The dealer portal, on both sides of it.
  | "dealership"
  | "quote_request"
  | "test_drive"
  | "lead";

export type Notification = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** An in-app path ("/compare?car=…"), never another site. */
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NewNotification = {
  kind: NotificationKind;
  title: string;
  body: string;
  link: string | null;
  /** Same key, same user: stored once, however often the event is replayed. */
  dedupeKey: string;
};

/** A showroom quote was recorded (from the showrooms feature). */
export type QuotePublished = { offerId: number; showroomId: string; variantId: string };

/** An admin moved a buyer's enquiry on (from the enquiries feature). */
export type EnquiryStatusUpdate = {
  enquiryId: string;
  userId: string;
  status: "new" | "sent" | "closed";
  showroomName: string;
  variantName: string;
  /** Tells two moves to the same status apart. */
  changedAt?: string | undefined;
};

/** Staff looked into a price a buyer reported (from the price-reports feature). */
export type PriceReportUpdate = {
  userId: string;
  reportId: string;
  reference: string;
  status: "received" | "in_review" | "corrected" | "not_changed";
  variantName: string;
};

/** A shortlisted car can be had for less (from the wishlist feature). */
export type LowerPriceFound = {
  userId: string;
  /** The subscription it was stored for: turning alerts off and on again makes a new one. */
  subscription: number;
  variantId: string;
  pincode: string;
  ownerType: string;
  paymentMode: string;
  offerId: number;
  payablePaise: Paise;
  previousPaise: Paise;
};

/** Buyers near a showroom hear about its new quote if they priced the car this recently. */
export const NEW_QUOTE_LOOKBACK_DAYS = 90;
