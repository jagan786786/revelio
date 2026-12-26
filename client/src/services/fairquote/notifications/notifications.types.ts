export type AppNotification = {
  id: string;
  kind:
    | "enquiry_update"
    | "new_quote"
    | "price_report"
    | "lower_price"
    | "dealership"
    | "quote_request"
    | "test_drive"
    | "lead";
  title: string;
  body: string;
  /** An in-app path, or null. */
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationSettings = {
  priceDrops: boolean;
  enquiryUpdates: boolean;
  weeklyDigest: boolean;
  whatsappTips: boolean;
};
