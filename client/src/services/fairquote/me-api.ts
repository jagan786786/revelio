/**
 * API CLIENT (the signed-in buyer's own data): price-check history, notifications and their
 * settings, and data rights. The API scopes every call to the token's user.
 */
import type { ApiRequest } from "./api-client";
import type {
  AppNotification,
  NotificationSettings,
  PersonalDataExport,
  SavedPriceCheck,
} from "./models";

type ApiPriceCheck = {
  variantId: string;
  variantName: string;
  pincode: string;
  ownerType: SavedPriceCheck["ownerType"];
  payment: SavedPriceCheck["payment"];
  fairLowPaise: number;
  fairHighPaise: number;
  checkedAt: string;
};

/** The same key the app uses on screen: one record per set of inputs. */
export const priceCheckId = (
  check: Pick<SavedPriceCheck, "variantId" | "pincode" | "ownerType" | "payment">,
) => [check.variantId, check.pincode, check.ownerType, check.payment].join("|");

const toSavedPriceCheck = (api: ApiPriceCheck): SavedPriceCheck => ({
  id: priceCheckId(api),
  variantId: api.variantId,
  variantName: api.variantName,
  pincode: api.pincode,
  ownerType: api.ownerType,
  payment: api.payment,
  fairLow: Math.round(api.fairLowPaise / 100),
  fairHigh: Math.round(api.fairHighPaise / 100),
  checkedAt: api.checkedAt,
});

export function createMeApi(request: ApiRequest) {
  return {
    async listPriceChecks(): Promise<SavedPriceCheck[]> {
      return (await request<{ data: ApiPriceCheck[] }>("/v1/price-checks")).data.map(
        toSavedPriceCheck,
      );
    },

    /** Idempotent: the same inputs update one record. */
    async savePriceCheck(check: SavedPriceCheck): Promise<SavedPriceCheck> {
      const saved = await request<ApiPriceCheck>(
        "/v1/price-checks",
        {
          variantId: check.variantId,
          pincode: check.pincode,
          ownerType: check.ownerType,
          payment: check.payment,
          fairLowPaise: Math.round(check.fairLow * 100),
          fairHighPaise: Math.round(check.fairHigh * 100),
        },
        { method: "PUT" },
      );
      return toSavedPriceCheck(saved);
    },

    async clearPriceChecks(): Promise<void> {
      await request<void>("/v1/price-checks", undefined, { method: "DELETE" });
    },

    async listNotifications(): Promise<{ notifications: AppNotification[]; unread: number }> {
      const body = await request<{ data: AppNotification[]; unreadCount: number }>(
        "/v1/notifications",
      );
      return { notifications: body.data, unread: body.unreadCount };
    },

    /** These ids, or all when omitted. */
    async markNotificationsRead(ids?: string[]): Promise<void> {
      await request("/v1/notifications/read", ids ? { ids } : {});
    },

    getNotificationSettings(): Promise<NotificationSettings> {
      return request<NotificationSettings>("/v1/me/notification-preferences");
    },

    saveNotificationSettings(settings: NotificationSettings): Promise<NotificationSettings> {
      return request<NotificationSettings>("/v1/me/notification-preferences", settings, {
        method: "PUT",
      });
    },

    exportMyData(): Promise<PersonalDataExport> {
      return request<PersonalDataExport>("/v1/me/data");
    },

    /**
     * Closes the caller's account: the API soft-deletes their data, blanks their details and
     * locks their sign-in. Nothing is removed. Safe to repeat.
     */
    async closeMyAccount(): Promise<void> {
      await request("/v1/me", undefined, { method: "DELETE" });
    },
  };
}
