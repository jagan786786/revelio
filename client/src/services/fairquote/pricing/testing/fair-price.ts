import type { ApiFairPrice } from "../pricing.api";

/** A trimmed response from `GET /v1/fair-price` for the Thar at 500084 on a loan. */
export const tharResponse: ApiFairPrice = {
  variant: {
    id: "thar-lx-4wd-at",
    brand: "Mahindra",
    model: "Thar",
    name: "LX 4WD AT",
    displayName: "Mahindra Thar LX 4WD AT",
  },
  location: { pincode: "500084", locality: "Kondapur", rtoCode: "TG-07", stateName: "Kondapur" },
  asOf: "2026-12-12",
  ownerType: "individual",
  paymentMode: "loan",
  fixed: {
    lines: [
      {
        component: "ex_showroom",
        label: "Ex-showroom price",
        amountPaise: 1_525_000_00,
        basis: "Manufacturer price",
        source: "Mahindra price list",
      },
      {
        component: "road_tax",
        label: "Road tax",
        amountPaise: 274_500_00,
        basis: "18% of ex-showroom",
        source: "Telangana MV Taxation Act",
      },
      {
        component: "road_safety_cess",
        label: "Road safety cess",
        amountPaise: 5_000_00,
        basis: "Fixed",
        source: "TG MV Taxation (Amendment) Act 2026",
      },
    ],
    totalPaise: 1_789_250_00,
  },
  insurance: { lowPaise: 37_973_00, highPaise: 44_073_00, source: "Market estimate" },
  onRoad: { lowPaise: 1_827_223_00, highPaise: 1_833_323_00 },
};

export const input = {
  variantId: "thar-lx-4wd-at",
  pincode: "500084",
  ownerType: "individual",
  payment: "loan",
} as const;
