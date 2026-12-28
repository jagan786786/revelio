"use client";

import { CarsView } from "./components/cars-view";
import { useCarsPage } from "./hooks/use-cars-page";

export function CarsPage() {
  return <CarsView state={useCarsPage()} />;
}
