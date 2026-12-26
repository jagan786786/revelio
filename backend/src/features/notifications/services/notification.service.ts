/**
 * SERVICE: in-app notifications. Listens to events from other features (it is their
 * notifier/listener, wired in container.ts) and serves the buyer's own list and settings.
 */
import type {
  EnquiryStatusUpdate,
  LowerPriceFound,
  NewNotification,
  Notification,
  NotificationPreferences,
  PriceReportUpdate,
  QuotePublished,
} from "../models/notification.model.js";
import type { NotificationRepository } from "../repositories/notification.repository.js";

const LIST_LIMIT = 50;

/** What the buyer reads for each enquiry status an admin can set. */
function enquiryMessage(update: EnquiryStatusUpdate): { title: string; body: string } {
  switch (update.status) {
    case "sent":
      return {
        title: `${update.showroomName} has your enquiry`,
        body: `We passed your enquiry about the ${update.variantName} to ${update.showroomName}. Expect them to get in touch soon.`,
      };
    case "closed":
      return {
        title: `Enquiry closed: ${update.showroomName}`,
        body: `Your enquiry about the ${update.variantName} is closed. You can contact another showroom from the Showrooms page.`,
      };
    case "new": // an enquiry starts as "new" silently; a change TO new is a reopening
      return {
        title: `Enquiry open again: ${update.showroomName}`,
        body: `We reopened your enquiry about the ${update.variantName}. We'll tell you when it reaches ${update.showroomName}.`,
      };
  }
}

export class NotificationService {
  constructor(private readonly repository: NotificationRepository) {}

  list(userId: string): Promise<{ notifications: Notification[]; unread: number }> {
    return this.repository.list(userId, LIST_LIMIT);
  }

  markRead(userId: string, ids: string[] | null): Promise<number> {
    return this.repository.markRead(userId, ids);
  }

  getPreferences(userId: string): Promise<NotificationPreferences> {
    return this.repository.getPreferences(userId);
  }

  async savePreferences(
    userId: string,
    preferences: NotificationPreferences,
  ): Promise<NotificationPreferences> {
    await this.repository.savePreferences(userId, preferences);
    return preferences;
  }

  /** Event: an admin moved the buyer's enquiry on. */
  async enquiryStatusChanged(update: EnquiryStatusUpdate): Promise<void> {
    await this.repository.addEnquiryUpdate(update.userId, {
      kind: "enquiry_update",
      ...enquiryMessage(update),
      link: "/settings?tab=enquiries",
      dedupeKey: ["enquiry", update.enquiryId, update.status, update.changedAt]
        .filter(Boolean)
        .join(":"),
    });
  }

  /** Event: a showroom quote was recorded. */
  async quotePublished(event: QuotePublished): Promise<number> {
    return this.repository.addNewQuote(event);
  }

  /** Event: staff looked into a price the buyer reported. They asked, so no setting hides it. */
  async priceReportChanged(update: PriceReportUpdate): Promise<void> {
    if (update.status === "received") return;
    await this.repository.add(update.userId, {
      kind: "price_report",
      ...reportMessage(update.status, update),
      link: "/price-reports",
      dedupeKey: `price_report:${update.reportId}:${update.status}`,
    });
  }

  /** Something these people asked for or have to do: no setting hides it. */
  async tell(userIds: readonly string[], notification: NewNotification): Promise<void> {
    for (const userId of userIds) await this.repository.add(userId, notification);
  }

  /** Event: a shortlisted car can be had for less. */
  async lowerPriceFound(event: LowerPriceFound): Promise<void> {
    await this.repository.addLowerPrice(event);
  }
}

function reportMessage(
  status: Exclude<PriceReportUpdate["status"], "received">,
  { reference, variantName }: PriceReportUpdate,
): { title: string; body: string } {
  const about = `your report ${reference} about the ${variantName}`;
  switch (status) {
    case "in_review":
      return { title: "We’re checking the price", body: `Someone is looking into ${about}.` };
    case "corrected":
      return {
        title: "Price corrected",
        body: `Thank you. The price in ${about} is corrected. See what changed.`,
      };
    case "not_changed":
      return { title: "Price checked", body: `We checked ${about} and kept the amount. See why.` };
  }
}
