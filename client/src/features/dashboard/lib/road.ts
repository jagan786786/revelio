import { routes } from "@/config/navigation";
import { purchaseFormHref } from "@/features/purchase-reports";
import { formatDay, formatMoment } from "@/lib/dates";
import { formatLakhRange, formatRupees } from "@/lib/format";
import { purchaseHref } from "@/lib/purchase-link";
import type { PriceCheckRecord } from "@/providers/workspace-store";
import type {
  Enquiry,
  FairPriceInput,
  PurchaseReport,
  QuoteRequest,
  TestDrive,
} from "@/services/fairquote";

export type StopStatus = "done" | "next" | "todo";
export type Stop = {
  id: "price" | "showroom" | "drive" | "bought";
  title: string;
  /** What happened there; or, before it, what it is for. */
  detail: string;
  status: StopStatus;
  /** Where to do it, or see it. */
  href: string;
  action: string;
};
/** Everything we know about this buyer's purchase, of any car, newest first. */
export type PurchaseFacts = {
  purchase: FairPriceInput;
  latest: PriceCheckRecord | undefined;
  /** The newest request for private offers in which they chose one. */
  chosen: QuoteRequest | undefined;
  enquiries: readonly Enquiry[];
  drives: readonly TestDrive[];
  reports: readonly PurchaseReport[];
};
export type Road = {
  /** Null when no car is priced yet. */
  car: { variantId: string; name: string } | null;
  stops: Stop[];
  /** The showroom they are dealing with, and its price if it gave them one. */
  showroom: { id: string; name: string; price: number | null } | null;
};

/** The one the buyer chose, else the one they wrote to, else the one they drive at. */
function showroomOf({ chosen, enquiry, drive }: Mine): Road["showroom"] {
  const branch = chosen?.branches.find(({ id }) => id === chosen.chosen?.responseId);
  if (chosen && branch) {
    const taken = branch.versions.find(({ version }) => version === chosen.chosen?.version);
    return { id: branch.showroomId, name: branch.showroomName, price: taken?.payable ?? null };
  }
  const other = enquiry ?? drive;
  return other ? { id: other.showroomId, name: other.showroomName, price: null } : null;
}
type Mine = {
  chosen: QuoteRequest | undefined;
  enquiry: Enquiry | undefined;
  drive: TestDrive | undefined;
};

/**
 * The buyer's way to their car as four stops, from what they have done with us. It is about one car:
 * the one whose offer they chose, else the one they looked up last.
 */
export function buildRoad(facts: PurchaseFacts): Road {
  const { latest, purchase } = facts;
  const car =
    (facts.chosen && { variantId: facts.chosen.variantId, name: facts.chosen.variantName }) ??
    (latest && { variantId: latest.variantId, name: latest.variantName }) ??
    null;
  const about = { ...purchase, ...(car && { variantId: car.variantId }) };
  const ofCar = ({ variantId }: { variantId: string }) => variantId === car?.variantId;
  const enquiry = facts.enquiries.find(ofCar);
  const drive = facts.drives.find(
    (one) => ofCar(one) && ["confirmed", "done"].includes(one.status),
  );
  const bought = facts.reports.find((one) => ofCar(one) && one.withdrawnAt === null);
  const chosen = facts.chosen;
  const showroom = showroomOf({ chosen, enquiry, drive });
  const priced = latest && ofCar(latest) ? latest : undefined;

  const stops: (Omit<Stop, "status"> & { done: boolean })[] = [
    {
      ...{ id: "price", title: "Price checked", done: priced !== undefined },
      detail: priced
        ? `Fair here: ${formatLakhRange(priced.fairLow, priced.fairHigh)}`
        : "Know the fair price before anybody tells you theirs.",
      href: car ? purchaseHref(routes.calculator, about) : routes.calculator,
      action: priced ? "Check again" : "Check the price",
    },
    {
      ...{ id: "showroom", title: "Showroom chosen", done: chosen !== undefined },
      detail:
        chosen && showroom
          ? `${showroom.name}${showroom.price === null ? "" : `, ${formatRupees(showroom.price)}`}`
          : enquiry
            ? `You wrote to ${enquiry.showroomName}. Ask others too, and compare.`
            : "Ask up to five showrooms, and choose the best offer.",
      href: chosen ? routes.quoteRequests : purchaseHref(routes.quoteRequests, about),
      action: chosen ? "See the offer" : "Ask for offers",
    },
    {
      ...{ id: "drive", title: "Test drive", done: drive?.status === "done" },
      detail:
        drive?.status === "done"
          ? `Done at ${drive.showroomName}`
          : drive
            ? `Booked: ${formatMoment(drive.startsAt)}, ${drive.showroomName}`
            : "Drive it before you pay anything.",
      href: drive ? routes.testDrives : purchaseHref(routes.testDrives, about),
      action: drive ? "See the booking" : "Book a test drive",
    },
    {
      ...{ id: "bought", title: "Bought", done: bought !== undefined },
      detail: bought
        ? `${formatDay(bought.boughtOn)}, ${formatRupees(bought.paid)}`
        : "You pay at the showroom. Then tell us what you paid.",
      // With the offer they chose, so that the form opens with its amounts filled in.
      href:
        chosen && !bought
          ? purchaseFormHref({ type: "private_offer", requestId: chosen.id })
          : routes.purchases,
      action: bought ? "See what you paid" : "I bought this car",
    },
  ];
  // Whoever has the car is at the end, whatever they did without us.
  const next = bought ? undefined : stops.find(({ done }) => !done)?.id;
  return {
    car,
    showroom,
    stops: stops.map(({ done, ...stop }) => ({
      ...stop,
      status: done ? "done" : stop.id === next ? "next" : "todo",
    })),
  };
}
