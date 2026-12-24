/** A quote for the Thar as an admin records it (POST /v1/admin/showroom-offers), taxed for one kind of buyer. */
import type { OwnerType } from "../../../shared/domain/purchase.js";
import { todayInIndia } from "../../../shared/utils/time.js";

const lakh = (value: number) => Math.round(value * 1_00_000 * 100);
const inDays = (days: number) => todayInIndia(new Date(Date.now() + days * 86_400_000));

export const quoteForBuyerKind = (ownerType: OwnerType, exShowroom = 15.25, day = 0) => ({
  showroomId: "deccan-auto",
  variantId: "thar-lx-4wd-at",
  ownerType,
  effectiveFrom: inDays(day),
  collectedOn: inDays(0),
  source: "dealer_quote",
  charges: [
    { code: "ex_showroom", amountPaise: lakh(exShowroom) },
    { code: "road_tax", amountPaise: lakh(ownerType === "individual" ? 2.745 : 3.05) },
    { code: "road_safety_cess", amountPaise: 5_000_00 },
    { code: "registration", amountPaise: 600_00 },
    { code: "hsrp", amountPaise: 1_100_00 },
    { code: "smart_card", amountPaise: 200_00 },
    { code: "tcs", amountPaise: 15_250_00 },
    { code: "insurance", amountPaise: lakh(0.42) },
  ],
});
