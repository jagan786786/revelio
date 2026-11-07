import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";

export function CommunityBanner() {
  return (
    <section className="grid gap-6 rounded-2xl border bg-card p-6 sm:p-8 md:grid-cols-[auto_1fr_auto] md:items-center">
      <div className="border-l-2 border-success pl-4">
        <p className="text-3xl font-bold tracking-tight text-success">₹27,000</p>
        <p className="mt-1 text-xs text-muted-foreground">avg. reported savings · demo data</p>
      </div>
      <p className="text-sm leading-6 text-muted-foreground">
        Hyderabad buyers who compared quotes before booking saved on insurance, bundled accessories
        and handling fees. Want the rules behind the numbers?
      </p>
      <Button asChild variant="outline">
        <Link href={routes.howWeCalculate}>
          How we calculate
          <ArrowRight />
        </Link>
      </Button>
    </section>
  );
}
