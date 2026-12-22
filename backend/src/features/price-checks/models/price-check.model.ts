/**
 * MODEL: a fair price a buyer checked, kept so their history follows them to any device.
 * One record per set of inputs; checking again replaces it. Money is integer paise.
 */
import type { OwnerType, PaymentMode } from "../../../shared/domain/purchase.js";

export type PriceCheck = {
  variantId: string;
  pincode: string;
  ownerType: OwnerType;
  payment: PaymentMode;
  fairLowPaise: number;
  fairHighPaise: number;
};

export type StoredPriceCheck = PriceCheck & { variantName: string; checkedAt: string };
