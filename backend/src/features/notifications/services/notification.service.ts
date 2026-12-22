/**
 * SERVICE: in-app notifications. Listens to events from other features (it is their
 * notifier/listener, wired in container.ts) and serves the buyer's own list and settings.
 */
import type {
  EnquiryStatusUpdate,
  Notification,
  NotificationPreferences,
  QuotePublished,
} from "../models/notification.model.js";
import type { NotificationRepository } from "../repositories/notification.repository.js";

const LIST_LIMIT = 50;

/** What the buyer reads for each enquiry status an admin can set. */
function enquiryMessage(update: EnquiryStatusUpdate): { title: string; body: string } | null {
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
    case "new":
      return null;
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
    const message = enquiryMessage(update);
    if (!message) return;
    await this.repository.addEnquiryUpdate(update.userId, {
      kind: "enquiry_update",
      ...message,
      link: "/settings?tab=enquiries",
      dedupeKey: `enquiry:${update.enquiryId}:${update.status}`,
    });
  }

  /** Event: a showroom quote was recorded. */
  async quotePublished(event: QuotePublished): Promise<number> {
    return this.repository.addNewQuote(event);
  }
}
