import { ChevronRight, FileCheck2, IndianRupee, Store, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { routes } from "@/config/navigation";

const tools: { href: string; title: string; description: string; icon: LucideIcon }[] = [
  {
    href: routes.quoteChecker,
    title: "Check a dealer quote",
    description: "Compare every line of a proforma with a fair Hyderabad estimate.",
    icon: FileCheck2,
  },
  {
    href: routes.calculator,
    title: "Calculate a fair price",
    description: "Know the on-road number for your variant before you visit.",
    icon: IndianRupee,
  },
  {
    href: routes.compare,
    title: "Compare showrooms",
    description: "See verified and estimated prices at dealers near you.",
    icon: Store,
  },
];

export function ToolCards() {
  return (
    <section aria-labelledby="tools" className="render-lazy border-t border-ink/15 py-16">
      <h2 id="tools" className="font-display text-3xl leading-tight sm:text-4xl">
        Start with what you have
      </h2>
      <ul className="mt-8 divide-y divide-border border-y border-border">
        {tools.map(({ href, title, description, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="group grid grid-cols-[auto_1fr_auto] items-center gap-5 py-5 transition-colors hover:bg-card sm:px-4"
            >
              <span className="flex size-11 items-center justify-center rounded-lg bg-accent text-primary">
                <Icon className="size-5" aria-hidden />
              </span>
              <span>
                <span className="block text-lg font-bold group-hover:text-primary">{title}</span>
                <span className="mt-0.5 block text-muted-foreground">{description}</span>
              </span>
              <ChevronRight
                className="size-5 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
