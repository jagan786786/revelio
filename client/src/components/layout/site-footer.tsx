import Link from "next/link";

import { LegalLinks } from "@/components/shared/legal-links";
import { footerNav } from "@/config/navigation";
import { siteConfig } from "@/config/site";
import { Logo } from "./logo";

/** The way to everything that isn't in the header, and what our prices are worth. */
export function SiteFooter() {
  return (
    <footer className="on-ink bg-ink pb-20 text-white md:pb-0 print:hidden">
      <div className="container-page py-10">
        <div className="grid gap-x-12 gap-y-9 lg:grid-cols-[1.3fr_3fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-[38ch] text-sm leading-6 text-white/80">
              What a new car really costs on the road near you, line by line, and which showroom
              asks less. We don’t sell cars: we are on your side of the desk.
            </p>
            <p lang="hi-Latn" className="mt-3 font-hand text-xl text-highlight">
              Har rupaye ka hisaab.
            </p>
          </div>
          <nav aria-label="All pages" className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {footerNav.map(({ title, items }) => (
              <div key={title}>
                <p className="text-sm font-bold">{title}</p>
                <ul className="mt-2">
                  {items.map(({ href, label }) => (
                    <li key={href}>
                      <Link
                        href={href}
                        className="inline-block py-1.5 text-sm text-white/75 hover:text-white hover:underline"
                      >
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <p className="mt-8 border-t border-white/15 pt-5 text-xs text-white/75 [&_a]:text-white [&_a]:underline">
          {siteConfig.name}: prices are estimates from checked rates. Confirm the final proforma
          with your dealer. <LegalLinks className="whitespace-nowrap" />
        </p>
      </div>
    </footer>
  );
}
