import { CalendarClock } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { CarPhoto } from "@/components/shared/car-photo";
import { ConfidenceBadge } from "@/components/shared/confidence-badge";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { useAccount } from "@/features/account";
import { signInHref } from "@/features/auth";
import { carHref } from "@/features/cars";
import { ContactShowroom } from "@/features/enquiries";
import { fuelLabel } from "@/lib/car-labels";
import { formatDay } from "@/lib/dates";
import { fairVerdict, verdictColour } from "@/lib/fair-verdict";
import { formatRupees } from "@/lib/format";
import { purchaseHref } from "@/lib/purchase-link";
import { cn } from "@/lib/utils";
import type { Purchase, ShowroomProfile } from "@/services/fairquote";
import type { ShowroomPageState } from "../hooks/use-showroom-page";

const sayWait = (days: number | null) => {
  if (days === null) return null;
  if (days === 0) return "In stock";
  return days < 14
    ? `Ready in ${String(days)} days`
    : `Ready in ${String(Math.round(days / 7))} weeks`;
};

/** One car at this showroom: its price, how that compares, and what to do about it. */
export function OfferCard({
  offer: { car, price },
  showroom,
  purchase,
  photos,
  link,
}: {
  offer: ShowroomPageState["offers"][number];
  showroom: ShowroomProfile;
  purchase: Purchase;
  photos: boolean;
  link: ShowroomPageState["link"];
}) {
  const { variant } = car;
  const verdict = fairVerdict(price);
  const facts = [
    sayWait(price.waitingDays),
    price.validUntil && `Price good until ${formatDay(price.validUntil)}`,
    ...price.extras.slice(0, 2),
  ].filter(Boolean);
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border bg-card">
      <Link href={link(carHref(variant.id))} className="group focus-visible:outline-offset-[-3px]">
        {photos && (
          <CarPhoto
            photo={car.photo}
            name={`${variant.brand} ${variant.model}`}
            model={variant.model}
          />
        )}
        <span className="block px-5 pt-4 text-lg font-bold leading-snug group-hover:text-primary">
          {variant.model} {variant.variant}
          {variant.fuel && (
            <span className="font-normal text-muted-foreground">, {fuelLabel[variant.fuel]}</span>
          )}
        </span>
      </Link>
      <div className="flex flex-1 flex-col gap-3 px-5 pb-5 pt-2">
        <div>
          <p className="font-display text-2xl tabular-nums">{formatRupees(price.price)}</p>
          <p className={cn("text-sm font-semibold", verdictColour[verdict.tone])}>{verdict.text}</p>
        </div>
        <div>
          <ConfidenceBadge showroom={price} />
        </div>
        {facts.length > 0 && (
          <ul className="text-sm text-muted-foreground">
            {facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex flex-col items-start gap-2 pt-1">
          <Contact showroom={showroom} variantId={variant.id} offerId={price.offerId} link={link} />
          <Button asChild variant="ghost" size="sm" className="-ml-3 text-primary">
            <Link href={purchaseHref(routes.testDrives, { ...purchase, variantId: variant.id })}>
              <CalendarClock aria-hidden /> Book a test drive
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}

function Contact({
  showroom,
  variantId,
  offerId,
  link,
}: {
  showroom: ShowroomProfile;
  variantId: string;
  offerId: number;
  link: ShowroomPageState["link"];
}) {
  const { isLoaded, account } = useAccount();
  const pathname = usePathname() ?? routes.showrooms;
  if (isLoaded && !account) {
    return (
      <Button asChild variant="outline" size="sm">
        <Link href={signInHref(link(pathname))}>Sign in to ask about it</Link>
      </Button>
    );
  }
  return <ContactShowroom showroom={{ ...showroom, offerId }} variant={{ id: variantId }} />;
}
