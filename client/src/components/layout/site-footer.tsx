import Link from "next/link";

import { LegalLinks } from "@/components/shared/legal-links";
import { footerNav } from "@/config/navigation";
import { siteConfig } from "@/config/site";

/** The way to everything that isn't in the header, and what our prices are worth. */
export function SiteFooter() {
  return (
    <footer className="border-t bg-background pb-20 md:pb-0 print:hidden">
      <div className="container-page py-10">
        <nav aria-label="All pages" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {footerNav.map(({ title, items }) => (
            <div key={title}>
              <p className="text-sm font-bold">{title}</p>
              <ul className="mt-2">
                {items.map(({ href, label }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="inline-block py-1.5 text-sm text-muted-foreground hover:text-primary"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <p className="mt-8 border-t pt-5 text-xs text-muted-foreground">
          {siteConfig.name}: prices are estimates from checked rates. Confirm the final proforma
          with your dealer. <LegalLinks className="whitespace-nowrap" />
        </p>
      </div>
    </footer>
  );
}
