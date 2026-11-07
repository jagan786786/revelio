import { ArrowRight, FileCheck2, IndianRupee, Store, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { routes } from "@/config/navigation";

const tools: { href: string; title: string; description: string; icon: LucideIcon }[] = [
  {
    href: routes.quoteChecker,
    title: "Quote checker",
    description: "Compare every line of a dealer proforma with a fair Hyderabad estimate.",
    icon: FileCheck2,
  },
  {
    href: routes.calculator,
    title: "Fair price calculator",
    description: "Know the on-road number for your variant before you visit a showroom.",
    icon: IndianRupee,
  },
  {
    href: routes.compare,
    title: "Showroom comparison",
    description: "See verified and estimated prices at dealers near you, side by side.",
    icon: Store,
  },
];

export function ToolCards() {
  return (
    <section aria-labelledby="tools" className="border-t py-14">
      <h2 id="tools" className="text-2xl font-bold tracking-tight">
        Everything you need before you sign
      </h2>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {tools.map(({ href, title, description, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group rounded-xl border bg-card p-6 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Icon className="size-6 text-primary" aria-hidden />
            <h3 className="mt-4 font-semibold">{title}</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
              Open
              <ArrowRight
                className="size-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
