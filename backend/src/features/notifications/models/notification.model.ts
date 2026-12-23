/**
 * MODEL: in-app notifications and what a buyer wants to be told about.
 * Plain data, no I/O. Delivery today is in-app; email or WhatsApp would be another
 * implementation of the same events (see NotificationService).
 */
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

export type NotificationKind = "enquiry_update" | "new_quote";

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

/** Buyers who priced the car within this distance of the showroom hear about its new quote. */
export const NEW_QUOTE_RADIUS_KM = 25;
/** …if they priced it this recently. */
export const NEW_QUOTE_LOOKBACK_DAYS = 90;
