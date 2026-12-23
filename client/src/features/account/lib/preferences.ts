import { z } from "zod";

/**
 * The buyer's preferences, kept in their Clerk user's `unsafeMetadata` so they follow the
 * account to any device without our own database yet. "Unsafe" means the browser can write
 * it: fine for preferences, never for anything that grants access (roles live in
 * `publicMetadata`, which only the server can change). Every read is validated, so a
 * hand-edited or old-format value falls back to defaults instead of breaking the app.
 */
const PINCODE = /^[1-9]\d{5}$/;

export const buyingPreferencesSchema = z.object({
  pincode: z.string().regex(PINCODE).catch("500084"),
  ownerType: z.enum(["individual", "individual_additional", "company"]).catch("individual"),
  payment: z.enum(["cash", "loan"]).catch("loan"),
  /** On-road budget in lakh; null when not set. */
  budgetLakh: z.number().positive().max(1000).nullable().catch(null),
});

export const notificationPreferencesSchema = z.object({
  priceDrops: z.boolean().catch(true),
  weeklyDigest: z.boolean().catch(false),
  whatsappTips: z.boolean().catch(false),
});

export const preferencesSchema = z.object({
  buying: buyingPreferencesSchema.catch(buyingPreferencesSchema.parse({})),
  notifications: notificationPreferencesSchema.catch(notificationPreferencesSchema.parse({})),
});

export type BuyingPreferences = z.infer<typeof buyingPreferencesSchema>;
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;
export type Preferences = z.infer<typeof preferencesSchema>;

export const defaultPreferences: Preferences = preferencesSchema.parse({});

/** Reads preferences from a user's `unsafeMetadata`, whatever shape it's in. */
export function readPreferences(unsafeMetadata: unknown): Preferences {
  const value = (unsafeMetadata as { preferences?: unknown } | null | undefined)?.preferences;
  return preferencesSchema.parse(value ?? {});
}

/** The metadata to save: other keys kept, preferences replaced. */
export function withPreferences(
  unsafeMetadata: Record<string, unknown> | null | undefined,
  preferences: Preferences,
): Record<string, unknown> {
  return { ...unsafeMetadata, preferences };
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0]?.[0], parts.at(-1)?.[0]] : [parts[0]?.[0]];
  return letters.join("").toUpperCase() || "?";
}
