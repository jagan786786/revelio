import { ChargeKinds } from "./components/charge-kinds";
import { Hero } from "./components/hero";
import { HowItWorks } from "./components/how-it-works";
import { ToolCards } from "./components/tool-cards";

export function HomePage() {
  return (
    <>
      <Hero />
      <ChargeKinds />
      <HowItWorks />
      <ToolCards />
    </>
  );
}
