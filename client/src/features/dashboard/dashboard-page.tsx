"use client";

import { PageHeader } from "@/components/shared/page-header";
import { siteConfig } from "@/config/site";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { useWorkspace } from "@/providers/workspace-store";
import { defaultVariantId } from "@/services/fairquote";
import { CurrentCarCard } from "./components/current-car-card";
import { JourneyCard } from "./components/journey-card";
import { NearbyShowrooms } from "./components/nearby-showrooms";
import { RecentChecks } from "./components/recent-checks";
import { buildJourney } from "./journey";

export function DashboardPage() {
  const workspace = useWorkspace();
  const { quoteCheck } = useQuoteCheck();
  const latest = workspace.history[0];

  const journey = buildJourney({
    priced: latest !== undefined,
    audited: quoteCheck !== null,
    compared: workspace.comparedAt !== null,
  });

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Your car purchase in ${siteConfig.region}: the fair price, the dealer's quote and where to buy.`}
      />
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <CurrentCarCard latest={latest} />
        <JourneyCard steps={journey} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <RecentChecks history={workspace.history} />
        <NearbyShowrooms variantId={workspace.selection?.variantId ?? defaultVariantId} />
      </div>
    </>
  );
}
