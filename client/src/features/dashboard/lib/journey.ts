import { routes } from "@/config/navigation";

export type JourneyStatus = "done" | "next" | "todo";

export type JourneyStep = {
  id: "price" | "audit" | "compare" | "negotiate";
  title: string;
  detail: string;
  href: string;
  status: JourneyStatus;
};

type JourneyFacts = { priced: boolean; audited: boolean; compared: boolean };

/**
 * The four steps of buying at a fair price. Each is done or not from what the buyer has
 * already done; the first open step is "next", so the dashboard always has one clear action.
 */
export function buildJourney({ priced, audited, compared }: JourneyFacts): JourneyStep[] {
  const steps: Omit<JourneyStep, "status">[] = [
    {
      id: "price",
      title: "Know the fair price",
      detail: "Fixed charges for your car and pincode, plus the insurance range.",
      href: routes.calculator,
    },
    {
      id: "audit",
      title: "Audit the dealer's quote",
      detail: "Enter the proforma and see every line that's above fair.",
      href: routes.quoteChecker,
    },
    {
      id: "compare",
      title: "Compare showrooms",
      detail: "Verified and estimated prices at dealers near you.",
      href: routes.compare,
    },
    {
      id: "negotiate",
      title: "Take your negotiation pack",
      detail: "The fair total and a short script for the showroom.",
      href: routes.negotiationPack,
    },
  ];
  const done: Record<JourneyStep["id"], boolean> = {
    price: priced,
    audit: audited,
    compare: compared,
    // The pack is the last step: it's "done" once everything before it is.
    negotiate: priced && audited && compared,
  };

  let nextAssigned = false;
  return steps.map((step) => {
    if (done[step.id]) return { ...step, status: "done" };
    if (nextAssigned) return { ...step, status: "todo" };
    nextAssigned = true;
    return { ...step, status: "next" };
  });
}
