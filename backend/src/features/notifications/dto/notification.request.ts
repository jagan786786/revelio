/**
 * DTO (in): marking notifications read, and notification preferences.
 */
import { z } from "zod";

/** POST /v1/notifications/read: these ids, or all when omitted. */
export const markReadBody = z.strictObject({
  ids: z.array(z.uuid()).min(1).max(100).optional(),
});

/** PUT /v1/me/notification-preferences: every setting. */
export const preferencesBody = z.strictObject({
  priceDrops: z.boolean(),
  enquiryUpdates: z.boolean(),
  weeklyDigest: z.boolean(),
  whatsappTips: z.boolean(),
});
