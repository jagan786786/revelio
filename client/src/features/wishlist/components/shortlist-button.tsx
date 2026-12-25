"use client";

import { Heart } from "lucide-react";

import { Button } from "@/components/ui/button";
import { RequirePermission } from "@/features/account";
import { cn } from "@/lib/utils";
import { isLiveApi, type FairPriceInput } from "@/services/fairquote";
import { useWishlist } from "../hooks/use-wishlist";

/** Puts this car, for this pincode, on the shortlist or takes it off. */
export function ShortlistButton({ purchase }: { purchase: FairPriceInput }) {
  if (!isLiveApi()) return null;
  return (
    <RequirePermission permission="wishlist:own">
      <Toggle purchase={purchase} />
    </RequirePermission>
  );
}

function Toggle({ purchase }: { purchase: FairPriceInput }) {
  const { items, loaded, busy, save, remove } = useWishlist();
  const { variantId, pincode, ownerType, payment } = purchase;
  const listed = items.some((item) => item.variantId === variantId && item.pincode === pincode);
  return (
    <Button
      variant="outline"
      aria-pressed={listed}
      disabled={!loaded || busy}
      onClick={() =>
        listed
          ? remove({ variantId, pincode })
          : save({ variantId, pincode, ownerType, payment, priceAlerts: false })
      }
    >
      <Heart className={cn(listed && "fill-current text-danger")} />
      {listed ? "On your shortlist" : "Add to shortlist"}
    </Button>
  );
}
