/**
 * REPOSITORY (interface): notifications and preferences, scoped to one user.
 */
import type {
  NewNotification,
  Notification,
  NotificationPreferences,
  QuotePublished,
} from "../models/notification.model.js";

export interface NotificationRepository {
  list(userId: string, limit: number): Promise<{ notifications: Notification[]; unread: number }>;
  /** Marks these (or, with null, all) of the user's notifications read; returns how many changed. */
  markRead(userId: string, ids: string[] | null): Promise<number>;
  getPreferences(userId: string): Promise<NotificationPreferences>;
  savePreferences(userId: string, preferences: NotificationPreferences): Promise<void>;
  /** Stores it unless the user turned enquiry updates off; false when not stored. */
  addEnquiryUpdate(userId: string, notification: NewNotification): Promise<boolean>;
  /** Tells every buyer who recently priced the car near the showroom; returns how many. */
  addNewQuote(event: QuotePublished): Promise<number>;
}
