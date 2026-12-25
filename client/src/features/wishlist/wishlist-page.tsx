"use client";

import { Heart, RefreshCw, Store, Trash2 } from "lucide-react";
import Link from "next/link";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadMore } from "@/components/shared/load-more";
import { NeedsLiveApi } from "@/components/shared/needs-live-api";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { routes } from "@/config/navigation";
import { formatRupees } from "@/lib/format";
import { boughtAs } from "@/lib/owner-type";
import { purchaseHref } from "@/lib/purchase-link";
import { isLiveApi, type WishlistItem } from "@/services/fairquote";
import { useWishlist } from "./hooks/use-wishlist";

export function WishlistPage() {
  const { items, loaded, failed, retry, more, save, remove, busy } = useWishlist();
  const live = isLiveApi();
  return (
    <>
      <PageHeader
        title="Shortlist"
        description="Cars you’re thinking about. Turn alerts on to hear when a showroom near you quotes less."
      />
      {!live && <NeedsLiveApi what="The shortlist" />}
      {live && !loaded && !failed && <CardSkeleton label="Loading your shortlist…" rows={3} />}
      {failed && !loaded && (
        <EmptyState
          icon={RefreshCw}
          title="Your shortlist didn’t load"
          description="Please try again."
          action={<Button onClick={retry}>Try again</Button>}
        />
      )}
      {loaded && items.length === 0 && (
        <EmptyState
          icon={Heart}
          title="Nothing on it yet"
          description="Press “Add to shortlist” under a fair price or on the Showrooms page."
          action={
            <Button asChild>
              <Link href={routes.calculator}>Work out a fair price</Link>
            </Button>
          }
        />
      )}
      {items.length > 0 && (
        <SectionCard id="shortlist" icon={Heart} title="Your cars" bodyClassName="p-0 sm:p-0">
          <ul className="divide-y">
            {items.map((item) => (
              <Item
                key={item.id}
                item={item}
                busy={busy}
                onAlerts={(priceAlerts) => save({ ...toPurchase(item), priceAlerts })}
                onRemove={() => remove(item)}
              />
            ))}
          </ul>
          <LoadMore label="Show more cars" {...more} />
          <p className="border-t bg-muted/30 px-5 py-3 text-xs text-muted-foreground sm:px-6">
            Alerts compare complete on-road quotes for the same car, place, buyer and payment. You
            can turn all price alerts off in{" "}
            <Link
              href={`${routes.settings}?tab=notifications`}
              className="font-semibold text-primary hover:underline"
            >
              Settings
            </Link>
            .
          </p>
        </SectionCard>
      )}
    </>
  );
}

const toPurchase = ({ variantId, pincode, ownerType, payment }: WishlistItem) => ({
  variantId,
  pincode,
  ownerType,
  payment,
});

function Item({
  item,
  busy,
  onAlerts,
  onRemove,
}: {
  item: WishlistItem;
  busy: boolean;
  onAlerts: (on: boolean) => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6">
      <div className="min-w-0">
        <h3 className="font-bold">{item.variantName}</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Pincode {item.pincode}, {boughtAs[item.ownerType]},{" "}
          {item.payment === "loan" ? "on a loan" : "in cash"}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {item.lowest === null
            ? "No complete showroom quote near it yet"
            : `Lowest we’ve seen near you: ${formatRupees(item.lowest)}`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <Switch
            checked={item.priceAlerts}
            disabled={busy}
            onCheckedChange={onAlerts}
            aria-label={`Alerts for the ${item.variantName} at ${item.pincode}`}
          />
          Alerts
        </label>
        <Button asChild variant="outline" size="sm">
          <Link href={purchaseHref(routes.compare, item)}>
            <Store /> Showrooms
          </Link>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={onRemove}
          aria-label={`Take the ${item.variantName} off your shortlist`}
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}
