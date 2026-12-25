/**
 * In-memory NotificationRepository for tests: per-user, once per dedupe key, honours
 * preferences. New quotes go to the users listed in `pricedNearby` for that car.
 */
import { randomUUID } from "node:crypto";
import {
  DEFAULT_PREFERENCES,
  type NewNotification,
  type Notification,
  type NotificationPreferences,
  type QuotePublished,
} from "../models/notification.model.js";
import type { NotificationRepository } from "../repositories/notification.repository.js";

export class InMemoryNotificationRepository implements NotificationRepository {
  private readonly items: (Notification & { userId: string; dedupeKey: string })[] = [];
  private readonly preferences = new Map<string, NotificationPreferences>();

  /** variantId → users who priced it near the showroom. */
  constructor(private readonly pricedNearby: Record<string, string[]> = {}) {}

  list(userId: string, limit: number) {
    const mine = this.items.filter((n) => n.userId === userId);
    return Promise.resolve({
      notifications: mine
        .slice()
        .reverse()
        .slice(0, limit)
        .map(({ userId: _u, dedupeKey: _k, ...n }) => n),
      unread: mine.filter((n) => n.readAt === null).length,
    });
  }

  markRead(userId: string, ids: string[] | null): Promise<number> {
    let changed = 0;
    for (const n of this.items) {
      if (n.userId === userId && n.readAt === null && (ids === null || ids.includes(n.id))) {
        n.readAt = new Date().toISOString();
        changed += 1;
      }
    }
    return Promise.resolve(changed);
  }

  getPreferences(userId: string): Promise<NotificationPreferences> {
    return Promise.resolve({ ...(this.preferences.get(userId) ?? DEFAULT_PREFERENCES) });
  }

  savePreferences(userId: string, preferences: NotificationPreferences): Promise<void> {
    this.preferences.set(userId, { ...preferences });
    return Promise.resolve();
  }

  async addEnquiryUpdate(userId: string, n: NewNotification): Promise<boolean> {
    if (!(await this.getPreferences(userId)).enquiryUpdates) return false;
    return this.add(userId, n);
  }

  async addNewQuote(event: QuotePublished): Promise<number> {
    let added = 0;
    for (const userId of this.pricedNearby[event.variantId] ?? []) {
      if (!(await this.getPreferences(userId)).priceDrops) continue;
      const stored = await this.add(userId, {
        kind: "new_quote",
        title: `New quote for ${event.variantId}`,
        body: `${event.showroomId} has a new on-road quote.`,
        link: `/compare?car=${event.variantId}`,
        dedupeKey: `new_quote:${String(event.offerId)}`,
      });
      if (stored) added += 1;
    }
    return added;
  }

  addLowerPrice(): Promise<boolean> {
    throw new Error("needs a database: test it in an integration test");
  }

  add(userId: string, n: NewNotification): Promise<boolean> {
    if (this.items.some((i) => i.userId === userId && i.dedupeKey === n.dedupeKey)) {
      return Promise.resolve(false);
    }
    this.items.push({
      ...n,
      id: randomUUID(),
      userId,
      readAt: null,
      createdAt: new Date().toISOString(),
    });
    return Promise.resolve(true);
  }
}
