"use client";

import { PageHeader } from "@/components/shared/page-header";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { useAccount } from "@/features/account";
import { useLatestCheck, usePriceHistory } from "@/providers/price-history";
import { useWorkspace } from "@/providers/workspace-store";
import { useNearbyShowrooms, usePurchase } from "@/features/purchase";
import { usePlace } from "@/features/place";
import { CurrentCarCard } from "./components/current-car-card";
import { JourneyCard } from "./components/journey-card";
import { NearbyShowrooms } from "./components/nearby-showrooms";
import { PromoCarousel } from "./components/promo-carousel";
import { RecentChecks } from "./components/recent-checks";
import { SummaryTiles } from "./components/summary-tiles";
import { TipsCarousel } from "./components/tips-carousel";
import { buildJourney } from "./lib/journey";

export function DashboardPage() {
  const workspace = useWorkspace();
  const { history } = usePriceHistory();
  const { quoteCheck } = useQuoteCheck();
  const { account } = useAccount();
  const latest = useLatestCheck();
  const firstName = account?.firstName || undefined;
  const purchase = usePurchase();
  const { place } = usePlace();
  const nearby = useNearbyShowrooms(purchase);

  const journey = buildJourney({
    priced: latest !== undefined,
    audited: quoteCheck !== null,
    compared: workspace.comparedAt !== null,
  });

  return (
    <div className="flex flex-col gap-8">
      <div>
        <PageHeader
          title={firstName ? `Welcome back, ${firstName}` : "Your car purchase"}
          description={`Your car purchase${place ? ` in ${place.district}` : ""}: the fair price, the dealer’s quote and where to buy.`}
        />
        <SummaryTiles
          latest={latest}
          quoteCheck={quoteCheck}
          budgetLakh={account?.preferences.buying.budgetLakh ?? null}
          nearby={nearby}
        />
      </div>
      <PromoCarousel />
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] [&>*]:min-w-0">
        <CurrentCarCard latest={latest} />
        <JourneyCard steps={journey} />
      </div>
      <TipsCarousel />
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] [&>*]:min-w-0">
        <RecentChecks history={history} />
        <NearbyShowrooms nearby={nearby} purchase={purchase} />
      </div>
    </div>
  );
}
