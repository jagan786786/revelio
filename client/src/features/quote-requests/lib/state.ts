import type { Availability, QuoteRequest, RequestState } from "@/services/fairquote";

export const stateBadge = {
  open: { label: "Waiting for prices", variant: "info" },
  closed: { label: "Deadline over", variant: "warning" },
  cancelled: { label: "Cancelled", variant: "muted" },
  chosen: { label: "You chose one", variant: "success" },
} as const satisfies Record<RequestState, { label: string; variant: string }>;

export function describeAvailability(availability: Availability): string {
  switch (availability.kind) {
    case "in_stock":
      return "In stock";
    case "waiting":
      return `Delivery in about ${String(availability.days)} days`;
    case "ask":
      return "Ask about stock";
  }
}

export type Offer = QuoteRequest["branches"][number] & {
  latest: QuoteRequest["branches"][number]["versions"][number] | undefined;
  /** It can be chosen today. */
  valid: boolean;
  lowest: boolean;
};

/**
 * The showrooms as a buyer compares them: lowest first, those without a price last. Only a price that
 * can still be had, with nothing left out, is called the lowest.
 */
export function rankOffers(request: QuoteRequest, today: string): Offer[] {
  const offers = request.branches.map((branch) => {
    const latest = branch.versions[0];
    return {
      ...branch,
      latest,
      valid: Boolean(branch.available && latest && latest.validUntil >= today),
    };
  });
  const comparable = offers.flatMap(({ latest, valid }) =>
    latest && valid && !latest.check?.missing.length ? [latest.payable] : [],
  );
  const best = comparable.length > 1 ? Math.min(...comparable) : null;
  return offers
    .map((offer) => ({
      ...offer,
      lowest: Boolean(
        offer.valid && !offer.latest?.check?.missing.length && offer.latest?.payable === best,
      ),
    }))
    .sort(
      (a, b) =>
        Number(b.valid) - Number(a.valid) ||
        (a.latest?.payable ?? Infinity) - (b.latest?.payable ?? Infinity),
    );
}

/** Deadlines a buyer can pick, from now. */
export const DEADLINES = [
  { value: "24", label: "Tomorrow, this time" },
  { value: "48", label: "In 2 days" },
  { value: "72", label: "In 3 days" },
  { value: "168", label: "In a week" },
] as const;
export const deadlineIn = (hours: string, now = Date.now()) =>
  new Date(now + Number(hours) * 3_600_000).toISOString();
