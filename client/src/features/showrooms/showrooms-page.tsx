"use client";

import { ShowroomsView } from "./components/showrooms-view";
import { useShowroomsPage } from "./hooks/use-showrooms-page";

export function ShowroomsPage() {
  return <ShowroomsView state={useShowroomsPage()} />;
}
