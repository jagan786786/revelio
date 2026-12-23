/**
 * SERVICE: what pages call. Picks the data source (Strategy): the API client or the demo
 * data. With the API configured (see `config.ts`), fair prices, the variant list, quote
 * templates, quote audits, showroom comparisons, enquiries and admin publishing use the
 * FairQuote API; otherwise the demo data (enquiries and publishing need the API).
 */
import { getToken } from "@clerk/nextjs";

import type { CloseReason, Confirmation, InboxQuery, RulesInForce } from "./admin-models";
import type { AdminToolsApi } from "./admin-tools-api";
import { apiBaseUrl } from "./config";
import { createLiveApi, type ApiMe } from "./api-client";
import { cars, defaultVariantId, showrooms } from "./demo/demo-data";
import { calculateFairPrice, defaultFairPriceInput, findVariant } from "./demo/demo-pricing";
import type {
  AdminEnquiry,
  AdminShowroom,
  AppNotification,
  CarVariant,
  EnquiryStatus,
  InboxPage,
  NewCar,
  NotificationSettings,
  PersonalDataExport,
  SavedPriceCheck,
  ShowroomInput,
  Enquiry,
  EnquiryReceipt,
  NewEnquiry,
  NewShowroomOffer,
  PublishedShowroomOffer,
  FairPrice,
  FairPriceInput,
  Purchase,
  QuoteCheck,
  Showroom,
  ShowroomComparison,
  NewExShowroomPrice,
  PublishedExShowroomPrice,
} from "./models";

export const PINCODE_PATTERN = /^\d{6}$/;

const liveApi = apiBaseUrl
  ? createLiveApi(apiBaseUrl, undefined, () => getToken().catch(() => null))
  : null;

/** The signed-in buyer as the API sees them; null when no API is configured. */
export async function getApiMe(): Promise<ApiMe | null> {
  return liveApi ? liveApi.getMe() : null;
}

export async function getFairPrice(input: FairPriceInput): Promise<FairPrice> {
  if (!PINCODE_PATTERN.test(input.pincode)) throw new Error("Enter a valid 6-digit pincode.");
  return liveApi ? liveApi.getFairPrice(input) : calculateFairPrice(input);
}

let liveVariants: Promise<CarVariant[]> | null = null;

/** After an admin adds a car: the next listVariants() asks the API again. */
export function forgetCachedVariants(): void {
  liveVariants = null;
}

/** The cars the calculator offers: the API's catalogue when live, the demo cars otherwise. */
export async function listVariants(): Promise<CarVariant[]> {
  if (!liveApi) return cars;
  // One request per page load: the catalogue rarely changes. A failure is not remembered.
  liveVariants ??= liveApi.listVariants().catch((error: unknown) => {
    liveVariants = null;
    throw error;
  });
  return liveVariants;
}

/** The tax rules in force today; only the live API has them. */
export async function getRulesInForce(stateCode: string): Promise<RulesInForce> {
  if (!liveApi) throw new Error("Connect the FairQuote API to read the rules.");
  return liveApi.getRulesInForce(stateCode);
}

/**
 * A quote for the chosen car, pre-filled with typical Hyderabad dealer amounts. The buyer
 * replaces them with the numbers on their own dealer's paper before comparing.
 */
export function getQuoteForVariant(
  variantId: string = defaultVariantId,
  purchase: Partial<Purchase> = {},
): QuoteCheck {
  const fair = calculateFairPrice({ ...purchase, variantId });
  return { lines: fair.lines, fair };
}

/**
 * The starting quote for a car and purchase: the API's fair price when live, so the
 * red-as-you-type check matches the audit; otherwise the demo quote.
 */
export async function getQuoteTemplate(input: FairPriceInput): Promise<QuoteCheck> {
  if (!liveApi) return getQuoteForVariant(input.variantId, input);
  const fair = await liveApi.getFairPrice(input);
  return { lines: fair.lines, fair };
}

/**
 * The line-by-line audit: the server's fair price and verdicts when the API is live. The demo quote
 * already carries fair amounts from the same rules, so it is returned as it is.
 */
export async function auditQuote(quote: QuoteCheck): Promise<QuoteCheck> {
  return liveApi ? liveApi.auditQuote(quote) : quote;
}

/** Admin: publish a manufacturer price. Needs the live API; there is nothing to publish to in the demo. */
export async function publishExShowroomPrice(
  price: NewExShowroomPrice,
  options?: Partial<Confirmation>,
): Promise<PublishedExShowroomPrice> {
  if (!liveApi) throw new Error("Connect the FairQuote API to publish prices.");
  return liveApi.publishExShowroomPrice(price, options);
}

/** The sample quote used on the home page and in the demo negotiation pack. */
export const getSampleQuote = (): QuoteCheck => getQuoteForVariant(defaultVariantId);

/** Demo: the sample showrooms within `radiusKm`, priced for this purchase, lowest price first. */
function demoShowrooms({ radiusKm, ...purchase }: FairPriceInput & { radiusKm: number }) {
  // Each sample showroom keeps its markup over the Thar's fair price and applies it to the
  // chosen car, scaled to the car's price, so no showroom ever lands below the fair price.
  const baseVariant = defaultFairPriceInput.variantId;
  const baseFair = calculateFairPrice({ variantId: baseVariant }).fairLow;
  const fair = calculateFairPrice(purchase).fairLow;
  const scale = findVariant(purchase.variantId).exShowroom / findVariant(baseVariant).exShowroom;
  return showrooms
    .filter((showroom) => showroom.distanceKm <= radiusKm)
    .map((showroom) => ({
      ...showroom,
      price: fair + Math.round(Math.max(showroom.price - baseFair, 0) * scale),
    }))
    .sort((left, right) => left.price - right.price)
    .map((showroom, index): Showroom => ({
      ...showroom,
      valuePrice: showroom.price,
      complete: true,
      badges: index === 0 ? ["lowest_price"] : [],
    }));
}

/** Showrooms near a pincode for one purchase, lowest price first (incomplete quotes last). */
export async function getShowroomComparison({
  radiusKm = 20,
  ...rest
}: Partial<FairPriceInput> & { radiusKm?: number } = {}): Promise<ShowroomComparison> {
  const purchase = { ...defaultFairPriceInput, ...rest };
  if (liveApi) {
    const variant = (await listVariants()).find((car) => car.id === purchase.variantId);
    if (!variant) throw new Error("We don’t price this car yet.");
    return liveApi.compareShowrooms({ ...purchase, radiusKm }, variant);
  }
  return {
    variant: findVariant(purchase.variantId),
    radiusKm,
    showrooms: demoShowrooms({ ...purchase, radiusKm }),
    sourceNote: "Showroom quotes · updated today",
  };
}

const needsApi = (what: string) => new Error(`Connect the FairQuote API to ${what}.`);

/** Sends an enquiry to a showroom (signed in). Needs the live API. */
export async function sendEnquiry(
  enquiry: NewEnquiry,
  idempotencyKey: string,
): Promise<EnquiryReceipt> {
  if (!liveApi) throw needsApi("contact showrooms");
  return liveApi.sendEnquiry(enquiry, idempotencyKey);
}

/** The signed-in buyer's enquiries; none in the demo. */
export async function listMyEnquiries(): Promise<Enquiry[]> {
  return liveApi ? liveApi.listMyEnquiries() : [];
}

/** The other admin tools (history, corrections, areas, rules, team…). They need the live API. */
export function adminTools(): AdminToolsApi {
  if (!liveApi) throw needsApi("use the admin tools");
  return liveApi;
}

/** Admin: every showroom (active or not). */
export async function listAdminShowrooms(): Promise<AdminShowroom[]> {
  if (!liveApi) throw needsApi("manage showrooms");
  return liveApi.listAdminShowrooms();
}

export async function createShowroom(showroom: ShowroomInput): Promise<AdminShowroom> {
  if (!liveApi) throw needsApi("add showrooms");
  return liveApi.createShowroom(showroom);
}

export async function updateShowroom(
  id: string,
  showroom: Omit<ShowroomInput, "id">,
  version: number,
): Promise<AdminShowroom> {
  if (!liveApi) throw needsApi("edit showrooms");
  return liveApi.updateShowroom(id, showroom, version);
}

export async function createCar(car: NewCar): Promise<NewCar & { id: string }> {
  if (!liveApi) throw needsApi("add cars");
  return liveApi.createCar(car);
}

/** Admin: one page of the enquiry inbox; `after` is the previous page's `nextAfter`. */
export async function listInbox(
  query: InboxQuery,
  after: string | null = null,
): Promise<InboxPage> {
  if (!liveApi) throw needsApi("see enquiries");
  return liveApi.listInbox(query, after);
}

export async function setEnquiryStatus(
  id: string,
  status: EnquiryStatus,
  reason: CloseReason | null = null,
): Promise<AdminEnquiry> {
  if (!liveApi) throw needsApi("update enquiries");
  return liveApi.setEnquiryStatus(id, status, reason);
}

/** Admin: record a showroom's quote. */
export async function publishShowroomOffer(
  offer: NewShowroomOffer,
  options?: { confirmUnusual?: boolean },
): Promise<PublishedShowroomOffer> {
  if (!liveApi) throw needsApi("publish showroom quotes");
  return liveApi.publishShowroomOffer(offer, options);
}

// --- The buyer's own data (live API only; the demo keeps history in the browser) ---------

export async function listPriceChecks(): Promise<SavedPriceCheck[]> {
  return liveApi ? liveApi.listPriceChecks() : [];
}

export async function savePriceCheck(check: SavedPriceCheck): Promise<void> {
  if (liveApi) await liveApi.savePriceCheck(check);
}

export async function clearPriceChecks(): Promise<void> {
  if (liveApi) await liveApi.clearPriceChecks();
}

export async function listNotifications(): Promise<{
  notifications: AppNotification[];
  unread: number;
}> {
  return liveApi ? liveApi.listNotifications() : { notifications: [], unread: 0 };
}

export async function markNotificationsRead(ids?: string[]): Promise<void> {
  if (liveApi) await liveApi.markNotificationsRead(ids);
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  if (!liveApi) throw needsApi("load notification settings");
  return liveApi.getNotificationSettings();
}

export async function saveNotificationSettings(
  settings: NotificationSettings,
): Promise<NotificationSettings> {
  if (!liveApi) throw needsApi("save notification settings");
  return liveApi.saveNotificationSettings(settings);
}

/** Everything the API holds about the buyer; null in the demo (nothing is held). */
export async function exportMyData(): Promise<PersonalDataExport | null> {
  return liveApi ? liveApi.exportMyData() : null;
}

/**
 * Closes the buyer's account at the API: soft delete + blanked details + sign-in locked.
 * Nothing to do in the demo (the caller then closes the account at Clerk itself).
 */
export async function closeMyAccount(): Promise<void> {
  if (liveApi) await liveApi.closeMyAccount();
}
