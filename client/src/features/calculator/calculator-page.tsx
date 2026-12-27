import { CircleHelp } from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { CalculatorScreen } from "./components/calculator-screen";

/** Server shell: the header is static HTML; the interactive calculator below runs in the browser. */
export function CalculatorPage() {
  return (
    <>
      <PageHeader
        title="Fair price"
        description="What this car should cost on the road in your area, split into what you must pay, what you can shop around for and what you can refuse."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={routes.howWeCalculate}>
              <CircleHelp />
              How we calculate
            </Link>
          </Button>
        }
      />
      <CalculatorScreen />
    </>
  );
}
