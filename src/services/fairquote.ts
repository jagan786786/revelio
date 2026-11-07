import {
  cars,
  defaultVariantId,
  samplePincode,
  sampleQuoteLines,
  showrooms,
  type FairPriceResponse,
  type PriceLine,
  type QuoteUploadResponse,
  type ShowroomComparisonResponse,
} from "./fairquote-data";

export type OwnerType = "individual" | "company";

const wait = (milliseconds = 350) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export const indianRupees = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);

export const shortRupees = (value: number) => {
  if (value >= 100_000) {
    const lakhs = value / 100_000;
    return `₹${lakhs.toFixed(lakhs % 1 === 0 ? 0 : 1)} L`;
  }
  return indianRupees(value);
};

export function calculateFairPrice(
  variantId = defaultVariantId,
  pincode = samplePincode,
  ownerType: OwnerType = "individual",
  loan = true,
): FairPriceResponse {
  const variant = cars.find((car) => car.id === variantId) ?? cars[0];
  const exShowroom = variant.exShowroom;
  const roadTax = Math.round(exShowroom * 0.15);
  const registration = Math.round(exShowroom * 0.0075);
  const tcs = exShowroom > 1_000_000 ? Math.round(exShowroom * 0.01) : 0;
  const hypothecation = loan ? 1_500 : 0;
  const fixedTotal = exShowroom + roadTax + registration + tcs + hypothecation;
  const insuranceLow = Math.round(exShowroom * 0.0249);
  const insuranceHigh = Math.round(exShowroom * 0.0289);
  const fairLow = fixedTotal + insuranceLow;
  const fairHigh = fixedTotal + insuranceHigh;
  const ratio = exShowroom / cars[0].exShowroom;
  const lines: PriceLine[] = sampleQuoteLines.map((line) => {
    let fairAmount = line.fairAmount;
    let dealerAmount = line.dealerAmount;
    if (line.id === "ex-showroom") {
      fairAmount = exShowroom;
      dealerAmount = exShowroom;
    } else if (line.id === "road-tax") {
      fairAmount = roadTax;
      dealerAmount = roadTax;
    } else if (line.id === "registration") {
      fairAmount = registration;
      dealerAmount = registration;
    } else if (line.id === "tcs") {
      fairAmount = tcs;
      dealerAmount = tcs;
    } else if (line.id === "hypothecation") {
      fairAmount = hypothecation;
      dealerAmount = hypothecation;
    } else if (line.id === "insurance") {
      fairAmount = insuranceLow;
      dealerAmount = Math.round(55_200 * ratio);
    } else if (line.id === "accessories") {
      dealerAmount = Math.round(13_200 * ratio);
    } else if (line.id === "handling") {
      dealerAmount = Math.round(8_000 * ratio);
    }
    if (ownerType === "company" && line.id === "tcs") {
      return { ...line, label: "TCS (1%)", fairAmount, dealerAmount };
    }
    return { ...line, fairAmount, dealerAmount };
  });

  return {
    variant,
    pincode,
    ownerType,
    loan,
    fixedTotal,
    fairLow,
    fairHigh,
    insuranceLow,
    insuranceHigh,
    lines,
    sourceDate: "Calculated · Telangana rules · today",
  };
}

export async function getFairPrice(
  variantId: string,
  pincode: string,
  ownerType: OwnerType,
  loan: boolean,
): Promise<FairPriceResponse> {
  await wait();
  if (!/^\d{6}$/.test(pincode)) throw new Error("Enter a valid 6-digit pincode.");
  return calculateFairPrice(variantId, pincode, ownerType, loan);
}

export async function uploadQuote(file: File): Promise<QuoteUploadResponse> {
  await wait(800);
  const fair = calculateFairPrice();
  const dealerTotal = 1_858_400;
  return {
    status: "review",
    fileName: file.name,
    lines: fair.lines,
    dealerTotal,
    fair,
    savings: dealerTotal - fair.fairLow,
  };
}

export async function getShowroomComparison(
  variantId: string,
  _lat = 17.46,
  _lng = 78.36,
  radiusKm = 20,
): Promise<ShowroomComparisonResponse> {
  await wait();
  const variant = cars.find((car) => car.id === variantId) ?? cars[0];
  const showroomsInRadius = showrooms
    .filter((showroom) => showroom.distanceKm <= radiusKm)
    .map((showroom) => ({
      ...showroom,
      effectivePrice: Math.round(
        showroom.effectivePrice * (variant.exShowroom / cars[0].exShowroom),
      ),
    }))
    .sort((left, right) => left.effectivePrice - right.effectivePrice);
  return {
    variant,
    radiusKm,
    showrooms: showroomsInRadius,
    sourceDate: "Showroom quotes · updated today",
  };
}

export function getSampleQuote(): QuoteUploadResponse {
  const fair = calculateFairPrice();
  return {
    status: "review",
    fileName: "dealer-proforma-sample.pdf",
    lines: fair.lines,
    dealerTotal: 1_858_400,
    fair,
    savings: 38_400,
  };
}
