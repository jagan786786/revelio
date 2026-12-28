"use client";

import { HomeView } from "./components/home-view";
import { useHomePage } from "./hooks/use-home-page";

export function HomePage() {
  return <HomeView state={useHomePage()} />;
}
