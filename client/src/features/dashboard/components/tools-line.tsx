import Link from "next/link";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";

/** For whoever has a quote in their hand already. */
export function ToolsLine() {
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-xl bg-accent p-5 sm:px-8">
      <p className="min-w-0 flex-[1_1_22rem]">
        <strong>Got a quote from a showroom?</strong> Check every line of it, then take your
        negotiation pack along.
      </p>
      <div className="flex flex-wrap gap-2.5">
        <Button asChild className="h-12 px-6 text-base font-bold">
          <Link href={routes.quoteChecker}>Check my quote</Link>
        </Button>
        <Button asChild variant="outline" className="h-12 px-6 text-base font-bold">
          <Link href={routes.negotiationPack}>Negotiation pack</Link>
        </Button>
      </div>
    </div>
  );
}
