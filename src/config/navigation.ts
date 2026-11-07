import { FileCheck2, Home, IndianRupee, Store, UserRound, type LucideIcon } from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
};

export const routes = {
  home: "/",
  quoteChecker: "/quote-checker",
  calculator: "/calculator",
  compare: "/compare",
  negotiationPack: "/negotiation-pack",
  profile: "/profile",
  howWeCalculate: "/how-we-calculate",
} as const;

export const mainNav: NavItem[] = [
  { href: routes.home, label: "Home", shortLabel: "Home", icon: Home },
  { href: routes.quoteChecker, label: "Check quote", shortLabel: "Check", icon: FileCheck2 },
  { href: routes.calculator, label: "Calculator", shortLabel: "Price", icon: IndianRupee },
  { href: routes.compare, label: "Compare", shortLabel: "Compare", icon: Store },
  { href: routes.profile, label: "Profile", shortLabel: "Profile", icon: UserRound },
];

export function isActiveRoute(pathname: string, href: string) {
  return href === routes.home ? pathname === href : pathname.startsWith(href);
}
