"use client";

import { PageHeader } from "@/components/shared/page-header";
import { siteConfig } from "@/config/site";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { useWorkspace } from "@/providers/workspace-store";
import { defaultVariantId } from "@/services/fairquote";
import { CurrentCarCard } from "./components/current-car-card";
import { JourneyCard } from "./components/journey-card";
import { NearbyShowrooms } from "./components/nearby-showrooms";
import { PromoCarousel } from "./components/promo-carousel";
import { RecentChecks } from "./components/recent-checks";
import { TipsCarousel } from "./components/tips-carousel";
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
    <div className="flex flex-col gap-8">
      <PageHeader
        className="mb-0 sm:mb-0"
        title="Your car purchase"
        description={`Fair price, the dealer's quote and where to buy in ${siteConfig.region}.`}
      />
      <PromoCarousel />
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] [&>*]:min-w-0">
        <CurrentCarCard latest={latest} />
        <JourneyCard steps={journey} />
      </div>
      <TipsCarousel />
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] [&>*]:min-w-0">
        <RecentChecks history={workspace.history} />
        <NearbyShowrooms variantId={workspace.selection?.variantId ?? defaultVariantId} />
      </div>
    </div>
  );
}
