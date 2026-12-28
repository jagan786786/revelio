"use client";

import { useQuery } from "@tanstack/react-query";
import { IndianRupee, MapPin, RefreshCw } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQueryState } from "nuqs";
import { Suspense, useEffect, type ReactNode } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { InfoNote } from "@/components/shared/info-note";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { navItemFor, routes } from "@/config/navigation";
import { PINCODE_PATTERN, placeQuery, variantsQuery } from "@/services/fairquote";
import { usePlace } from "../hooks/use-place";
import { setGuestPlace } from "../lib/guest-place";
import { needsPlace, needsPrices } from "../lib/pages";
import { PricedStates } from "./priced-states";
import { PlaceChooser } from "./place-chooser";

/**
 * Around every page. Before a buyer has said where they are, a page about buying asks for that first.
 * In a state we have no prices for yet, a page of prices says so, instead of failing on each question.
 */
export function PlaceGate({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? routes.home;
  const { isLoaded, pincode, choose } = usePlace();
  if (!isLoaded || !needsPlace(pathname)) return children;

  return (
    <Suspense fallback={children}>
      <AtThePlace pathname={pathname} chosen={pincode} onChoose={choose}>
        {children}
      </AtThePlace>
    </Suspense>
  );
}

/** Asks where they are, unless they have said so or the link they opened is about a place. */
function AtThePlace({
  pathname,
  chosen,
  onChoose,
  children,
}: {
  pathname: string;
  chosen: string | null;
  onChoose: (pincode: string) => Promise<void>;
  children: ReactNode;
}) {
  // A link can be about another place than their own.
  const [linked] = useQueryState("pincode");
  const place = linked && PINCODE_PATTERN.test(linked) ? linked : null;
  const pincode = place ?? chosen;
  // Somebody new, brought by a link: they stay at its place, and can change it at the top of the page.
  useEffect(() => {
    if (chosen === null && place !== null) setGuestPlace(place);
  }, [chosen, place]);
  if (pincode === null) {
    return (
      <>
        <PageHeader
          title="Where are you buying your car?"
          description="Road tax, fees and showrooms are different in every place, so this comes first."
        />
        <PlaceChooser onChoose={onChoose} />
      </>
    );
  }
  return (
    <WherePriced pathname={pathname} pincode={pincode}>
      {children}
    </WherePriced>
  );
}

/** The page, unless it is about prices and there are none at the place it is asked for. */
function WherePriced({
  pathname,
  pincode,
  children,
}: {
  pathname: string;
  pincode: string;
  children: ReactNode;
}) {
  const catalogue = useQuery(variantsQuery());
  const { data: place } = useQuery(placeQuery(pincode));
  if (place?.carsPriced !== 0) {
    // Without the cars there is nothing to ask a price for: the page would wait for ever.
    if (!needsPrices(pathname) || !catalogue.isError) return children;
    return (
      <>
        <PageHeader title={navItemFor(pathname)?.label ?? "Prices"} />
        <div role="alert">
          <EmptyState
            icon={RefreshCw}
            title="Prices didn’t load"
            description={catalogue.error.message}
            action={<Button onClick={() => void catalogue.refetch()}>Try again</Button>}
          />
        </div>
      </>
    );
  }
  if (!needsPrices(pathname)) {
    return (
      <>
        <InfoNote icon={MapPin} className="mb-6">
          We have no checked prices in {place.stateName} yet, so there is nothing to compare for{" "}
          {place.locality} today.
        </InfoNote>
        {children}
      </>
    );
  }
  return (
    <>
      <PageHeader title={navItemFor(pathname)?.label ?? "Prices"} />
      <EmptyState
        icon={IndianRupee}
        title={`No prices in ${place.stateName} yet`}
        description="We only show prices we have checked, and we have none for this state so far."
        action={
          <Button asChild variant="outline">
            <Link href={routes.location}>
              <MapPin /> Change location
            </Link>
          </Button>
        }
      />
      <PricedStates />
    </>
  );
}
