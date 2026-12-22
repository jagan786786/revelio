import {
  BookOpenCheck,
  FileCheck2,
  Handshake,
  IndianRupee,
  LayoutDashboard,
  Settings,
  Store,
  type LucideIcon,
  ShieldCheck,
  Building2,
  Inbox,
} from "lucide-react";

import type { Permission } from "@/lib/permissions";

export type NavItem = {
  href: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  /** Shown only to sessions holding this permission (the API checks it again). */
  permission?: Permission;
};

export const routes = {
  adminPrices: "/admin/prices",
  adminOffers: "/admin/offers",
  adminCatalogue: "/admin/catalogue",
  adminEnquiries: "/admin/enquiries",
  notifications: "/notifications",
  home: "/",
  quoteChecker: "/quote-checker",
  calculator: "/calculator",
  compare: "/compare",
  negotiationPack: "/negotiation-pack",
  settings: "/settings",
  howWeCalculate: "/how-we-calculate",
} as const;

/** The buying workflow, in the order a buyer moves through it. */
export const workspaceNav: NavItem[] = [
  { href: routes.home, label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard },
  { href: routes.calculator, label: "Fair price", shortLabel: "Price", icon: IndianRupee },
  { href: routes.quoteChecker, label: "Quote audit", shortLabel: "Audit", icon: FileCheck2 },
  { href: routes.compare, label: "Showrooms", shortLabel: "Showrooms", icon: Store },
  { href: routes.negotiationPack, label: "Negotiation pack", shortLabel: "Pack", icon: Handshake },
];

/** Shown only to admins (Clerk publicMetadata.role = "admin"). */
export const adminNav: NavItem[] = [
  {
    href: routes.adminPrices,
    label: "Publish prices",
    shortLabel: "Admin",
    icon: ShieldCheck,
    permission: "prices:publish",
  },
  {
    href: routes.adminOffers,
    label: "Showroom quotes",
    shortLabel: "Quotes",
    icon: Store,
    permission: "offers:publish",
  },
  {
    href: routes.adminCatalogue,
    label: "Showrooms and cars",
    shortLabel: "Catalogue",
    icon: Building2,
    permission: "catalogue:manage",
  },
  {
    href: routes.adminEnquiries,
    label: "Enquiry inbox",
    shortLabel: "Inbox",
    icon: Inbox,
    permission: "enquiries:manage",
  },
];

export const supportNav: NavItem[] = [
  { href: routes.howWeCalculate, label: "Methodology", shortLabel: "Method", icon: BookOpenCheck },
  { href: routes.settings, label: "Settings", shortLabel: "Settings", icon: Settings },
];

/** Five tabs fit a phone's bottom bar; the pack is reached from the audit and the dashboard. */
export const mobileNav: NavItem[] = [
  workspaceNav[0]!,
  workspaceNav[1]!,
  workspaceNav[2]!,
  workspaceNav[3]!,
  supportNav[1]!,
];

const allNav = [...workspaceNav, ...supportNav];

export function isActiveRoute(pathname: string, href: string) {
  return href === routes.home ? pathname === href : pathname.startsWith(href);
}

/** The nav item for the current page, for the top bar's title. */
export function navItemFor(pathname: string): NavItem | undefined {
  return allNav.find((item) => isActiveRoute(pathname, item.href));
}
