"use client";

import { PageHeader } from "@/components/shared/page-header";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { useAccount } from "@/features/account";
import { useLatestCheck, usePriceHistory } from "@/providers/price-history";
import { useNearbyShowrooms, usePurchase } from "@/features/purchase";
import { usePlace } from "@/features/place";
import { BuyingRoad } from "./components/buying-road";
import { CurrentCarCard } from "./components/current-car-card";
import { NearbyShowrooms } from "./components/nearby-showrooms";
import { RecentChecks } from "./components/recent-checks";
import { SummaryTiles } from "./components/summary-tiles";
import { TipsCarousel } from "./components/tips-carousel";
import { ToolsLine } from "./components/tools-line";
import { useRoad } from "./hooks/use-road";

export function DashboardPage() {
  const { history } = usePriceHistory();
  const { quoteCheck } = useQuoteCheck();
  const { account } = useAccount();
  const latest = useLatestCheck();
  const firstName = account?.firstName || undefined;
  const purchase = usePurchase();
  const { place } = usePlace();
  const nearby = useNearbyShowrooms(purchase);
  const road = useRoad();

  return (
    <div className="flex flex-col gap-8">
      <div>
        <PageHeader
          title={firstName ? `Welcome back, ${firstName}` : "Your car purchase"}
          description={`Your car purchase${place ? ` in ${place.district}` : ""}: how far you are, and what comes next.`}
        />
        <BuyingRoad road={road} />
      </div>
      {/* Before the first price there is nothing in these; the road says where to begin. */}
      {latest && (
        <>
          <SummaryTiles
            latest={latest}
            quoteCheck={quoteCheck}
            budgetLakh={account?.preferences.buying.budgetLakh ?? null}
            nearby={nearby}
          />
          <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] [&>*]:min-w-0">
            <CurrentCarCard latest={latest} />
            <NearbyShowrooms nearby={nearby} purchase={purchase} />
          </div>
        </>
      )}
      <ToolsLine />
      {history.length > 0 && <RecentChecks history={history} />}
      <TipsCarousel />
    </div>
  );
}
