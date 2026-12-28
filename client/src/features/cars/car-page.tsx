"use client";

import { CarView } from "./components/car-view";
import { useCarPage } from "./hooks/use-car-page";

export function CarPage({ variantId }: { variantId: string }) {
  return <CarView state={useCarPage(variantId)} />;
}
