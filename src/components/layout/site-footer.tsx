import Link from "next/link";

import { routes } from "@/config/navigation";
import { siteConfig } from "@/config/site";

const footerLinks = [
  { href: routes.howWeCalculate, label: "How we calculate" },
  { href: routes.calculator, label: "Fair price calculator" },
  { href: routes.compare, label: "Compare showrooms" },
];

export function SiteFooter() {
  return (
    <footer className="render-lazy mt-16 [contain-intrinsic-size:auto_140px] border-t bg-card print:hidden">
      <div className="container-page flex flex-col gap-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>
          © {new Date().getFullYear()} {siteConfig.name} · Demo estimates for {siteConfig.region},{" "}
          {siteConfig.state}. Confirm the final proforma with your dealer.
        </p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          {footerLinks.map((link) => (
            <Link key={link.href} href={link.href} className="hover:text-foreground">
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
