import type { FairPriceInput } from "@/services/fairquote";

/**
 * The buyer's preferences, kept in their Clerk user's `unsafeMetadata` so they follow the
 * account to any device without our own database yet. "Unsafe" means the browser can write
 * it: fine for preferences, never for anything that grants access (roles live in
 * `publicMetadata`, which only the server can change). Every read is validated, so a
 * hand-edited or old-format value falls back to defaults instead of breaking the app.
 *
 * Checked by hand, not with zod: every page reads this, so a schema library here would be
 * downloaded before any page of the app could start.
 */
const PINCODE = /^[1-9]\d{5}$/;
const OWNER_TYPES = ["individual", "individual_additional", "company"] as const;
const PAYMENTS = ["cash", "loan"] as const;
const MAX_BUDGET_LAKH = 1000;

export type BuyingPreferences = Pick<FairPriceInput, "ownerType" | "payment"> & {
  /** Where they are; null until they have chosen it. */
  pincode: string | null;
  /** On-road budget in lakh; null when not set. */
  budgetLakh: number | null;
};

export type NotificationPreferences = {
  priceDrops: boolean;
  weeklyDigest: boolean;
  whatsappTips: boolean;
};

export type Preferences = { buying: BuyingPreferences; notifications: NotificationPreferences };

export const defaultPreferences: Preferences = {
  buying: { pincode: null, ownerType: "individual", payment: "loan", budgetLakh: null },
  notifications: { priceDrops: true, weeklyDigest: false, whatsappTips: false },
};

const fieldsOf = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

const oneOf = <T>(options: readonly T[], value: unknown, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

const flag = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

/** Reads preferences from a user's `unsafeMetadata`, whatever shape it's in. */
export function readPreferences(unsafeMetadata: unknown): Preferences {
  const saved = fieldsOf(fieldsOf(unsafeMetadata).preferences);
  const buying = fieldsOf(saved.buying);
  const notifications = fieldsOf(saved.notifications);
  const defaults = defaultPreferences;
  const { pincode, budgetLakh } = buying;
  return {
    buying: {
      pincode:
        typeof pincode === "string" && PINCODE.test(pincode) ? pincode : defaults.buying.pincode,
      ownerType: oneOf(OWNER_TYPES, buying.ownerType, defaults.buying.ownerType),
      payment: oneOf(PAYMENTS, buying.payment, defaults.buying.payment),
      budgetLakh:
        typeof budgetLakh === "number" && budgetLakh > 0 && budgetLakh <= MAX_BUDGET_LAKH
          ? budgetLakh
          : defaults.buying.budgetLakh,
    },
    notifications: {
      priceDrops: flag(notifications.priceDrops, defaults.notifications.priceDrops),
      weeklyDigest: flag(notifications.weeklyDigest, defaults.notifications.weeklyDigest),
      whatsappTips: flag(notifications.whatsappTips, defaults.notifications.whatsappTips),
    },
  };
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
