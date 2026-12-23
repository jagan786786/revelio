import { ownerTypeLabel } from "@/lib/owner-type";
import { CarFront, IndianRupee, MapPin } from "lucide-react";
import Link from "next/link";

import { FairMark } from "@/components/shared/pen-marks";
import { Stat } from "@/components/shared/stat";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { formatLakhRange, formatRupees } from "@/lib/format";
import { purchaseHref } from "@/lib/purchase-link";
import type { PriceCheckRecord } from "@/providers/workspace-store";

export function CurrentCarCard({ latest }: { latest: PriceCheckRecord | undefined }) {
  if (!latest) {
    return (
      <section className="paper flex flex-col justify-between gap-6 px-6 py-7 sm:px-8">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <CarFront className="size-4" aria-hidden />
            No car priced yet
          </p>
          <h2 className="font-display mt-3 text-2xl leading-tight sm:text-3xl">
            Start with the car you want and your pincode.
          </h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
            We work out what you must pay by law in your area, so you know the number before any
            showroom gives you theirs.
          </p>
        </div>
        <Button asChild size="lg" className="w-full sm:w-auto">
          <Link href={routes.calculator}>
            <IndianRupee />
            Price a car
          </Link>
        </Button>
      </section>
    );
  }

  return (
    <section className="paper @container px-6 py-7 sm:px-8">
      <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <CarFront className="size-4" aria-hidden />
        Your car
      </p>
      <h2 className="font-display mt-2 text-2xl leading-tight sm:text-3xl">{latest.variantName}</h2>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
        <MapPin className="size-3.5" aria-hidden />
        Pincode {latest.pincode} · {ownerTypeLabel[latest.ownerType]} ·{" "}
        {latest.payment === "loan" ? "Loan" : "Cash"}
      </p>
      <p className="font-display mt-6 whitespace-nowrap text-[min(2.75rem,9cqi)] leading-none">
        <FairMark>{formatLakhRange(latest.fairLow, latest.fairHigh)}</FairMark>
      </p>
      <p className="mt-2 text-sm text-muted-foreground">Fair on-road price</p>
      <div className="mt-6 grid grid-cols-2 gap-4 border-t pt-5">
        <Stat label="Lowest fair" value={formatRupees(latest.fairLow)} />
        <Stat label="Highest fair" value={formatRupees(latest.fairHigh)} />
      </div>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button asChild>
          <Link href={purchaseHref(routes.quoteChecker, latest)}>Audit a quote for this car</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={routes.calculator}>Change car</Link>
        </Button>
      </div>
    </section>
  );
}
