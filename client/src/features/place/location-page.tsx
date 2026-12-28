"use client";

import { useRouter } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { PlaceChooser } from "./components/place-chooser";
import { backFrom } from "./lib/back";
import { usePlace } from "./hooks/use-place";

/** Changing where you are. */
export function LocationPage() {
  const router = useRouter();
  const { pincode, place, choose } = usePlace();
  return (
    <>
      <PageHeader
        title="Your location"
        description={
          place
            ? `Now: ${place.locality}, ${place.district}, ${place.stateName} (${place.pincode}).`
            : "Prices, road tax and showrooms are for the place you choose."
        }
      />
      <PlaceChooser
        current={pincode}
        onChoose={async (next) => {
          await choose(next);
          router.push(backFrom(window.location.search, window.location.origin));
        }}
      />
    </>
  );
}
