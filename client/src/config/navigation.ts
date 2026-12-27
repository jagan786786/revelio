import {
  BadgeCheck,
  BookOpenCheck,
  Briefcase,
  CalendarClock,
  Calculator,
  FileCheck2,
  Flag,
  FolderHeart,
  Gauge,
  Handshake,
  Heart,
  History,
  IndianRupee,
  Landmark,
  LayoutDashboard,
  MapPinned,
  MessagesSquare,
  Receipt,
  Settings,
  Store,
  TrendingUp,
  TriangleAlert,
  Users,
  Wallet,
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

/** A new page also goes into the API's list for error reports (backend app-errors/dto). */
export const routes = {
  adminHome: "/admin",
  adminAreas: "/admin/areas",
  adminRules: "/admin/rules",
  adminTeam: "/admin/team",
  adminActivity: "/admin/activity",
  adminPrices: "/admin/prices",
  adminOffers: "/admin/offers",
  adminCatalogue: "/admin/catalogue",
  adminPriceReports: "/admin/price-reports",
  adminMarket: "/admin/market",
  adminPurchases: "/admin/purchases",
  adminEnquiries: "/admin/enquiries",
  adminDealers: "/admin/dealers",
  dealer: "/dealer",
  dealerInventory: "/dealer/inventory",
  dealerRequests: "/dealer/requests",
  dealerLeads: "/dealer/leads",
  dealerAppointments: "/dealer/appointments",
  dealerTeam: "/dealer/team",
  quoteRequests: "/quote-requests",
  testDrives: "/test-drives",
  notifications: "/notifications",
  home: "/",
  /** Where the buyer is; leads here from the top bar. */
  location: "/location",
  quoteChecker: "/quote-checker",
  calculator: "/calculator",
  compare: "/compare",
  negotiationPack: "/negotiation-pack",
  savedQuotes: "/saved-quotes",
  quoteComparison: "/quote-comparison",
  wishlist: "/wishlist",
  budget: "/budget",
  costs: "/costs",
  priceReports: "/price-reports",
  settings: "/settings",
  market: "/market",
  purchases: "/purchases",
  howWeCalculate: "/how-we-calculate",
  privacy: "/privacy",
  terms: "/terms",
} as const;

/** The buying workflow, in the order a buyer moves through it. */
export const workspaceNav: NavItem[] = [
  { href: routes.home, label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard },
  { href: routes.calculator, label: "Fair price", shortLabel: "Price", icon: IndianRupee },
  { href: routes.quoteChecker, label: "Quote audit", shortLabel: "Audit", icon: FileCheck2 },
  { href: routes.compare, label: "Showrooms", shortLabel: "Showrooms", icon: Store },
  { href: routes.market, label: "Price trends", shortLabel: "Trends", icon: TrendingUp },
  { href: routes.negotiationPack, label: "Negotiation pack", shortLabel: "Pack", icon: Handshake },
  {
    href: routes.quoteRequests,
    label: "Private offers",
    shortLabel: "Offers",
    icon: MessagesSquare,
  },
  { href: routes.testDrives, label: "Test drives", shortLabel: "Drives", icon: CalendarClock },
  { href: routes.savedQuotes, label: "Saved quotes", shortLabel: "Saved", icon: FolderHeart },
  { href: routes.purchases, label: "What I paid", shortLabel: "Paid", icon: Receipt },
  { href: routes.wishlist, label: "Shortlist", shortLabel: "Shortlist", icon: Heart },
  { href: routes.budget, label: "Cars in my budget", shortLabel: "Budget", icon: Wallet },
  { href: routes.costs, label: "Loan and running cost", shortLabel: "Costs", icon: Calculator },
];

/** Shown to staff, each item only with its permission (roles: backend permissions.ts). */
export const adminNav: NavItem[] = [
  {
    href: routes.adminHome,
    label: "Admin home",
    shortLabel: "Admin",
    icon: Gauge,
    permission: "overview:read",
  },
  {
    href: routes.adminPrices,
    label: "Publish prices",
    shortLabel: "Prices",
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
  {
    href: routes.adminDealers,
    label: "Dealers",
    shortLabel: "Dealers",
    icon: BadgeCheck,
    permission: "dealers:verify",
  },
  {
    href: routes.adminPriceReports,
    label: "Reported prices",
    shortLabel: "Reports",
    icon: Flag,
    permission: "price-reports:manage",
  },
  {
    href: routes.adminMarket,
    label: "Unusual prices",
    shortLabel: "Unusual",
    icon: TriangleAlert,
    permission: "market:review",
  },
  {
    href: routes.adminPurchases,
    label: "Paid prices",
    shortLabel: "Paid",
    icon: Receipt,
    permission: "purchase-reports:review",
  },
  {
    href: routes.adminAreas,
    label: "Areas",
    shortLabel: "Areas",
    icon: MapPinned,
    permission: "catalogue:manage",
  },
  {
    href: routes.adminRules,
    label: "Tax and insurance",
    shortLabel: "Rules",
    icon: Landmark,
    permission: "rules:manage",
  },
  {
    href: routes.adminTeam,
    label: "Team",
    shortLabel: "Team",
    icon: Users,
    permission: "team:manage",
  },
  {
    href: routes.adminActivity,
    label: "Activity",
    shortLabel: "Activity",
    icon: History,
    permission: "activity:read",
  },
];

export const supportNav: NavItem[] = [
  { href: routes.howWeCalculate, label: "Methodology", shortLabel: "Method", icon: BookOpenCheck },
  { href: routes.priceReports, label: "Reported prices", shortLabel: "Reports", icon: Flag },
  { href: routes.dealer, label: "For dealers", shortLabel: "Dealer", icon: Briefcase },
  { href: routes.settings, label: "Settings", shortLabel: "Settings", icon: Settings },
];

/** Five fit a phone's bottom bar: these four, and a Menu button that opens the whole list. */
export const mobileNav: NavItem[] = [
  workspaceNav[0]!,
  workspaceNav[1]!,
  workspaceNav[2]!,
  workspaceNav[3]!,
];

const allNav = [...workspaceNav, ...supportNav, ...adminNav];

export function isActiveRoute(pathname: string, href: string) {
  // Other pages live under these two, so only the page itself counts.
  return href === routes.home || href === routes.adminHome
    ? pathname === href
    : pathname.startsWith(href);
}

/** The nav item for the current page, for the top bar's title. */
export function navItemFor(pathname: string): NavItem | undefined {
  return allNav.find((item) => isActiveRoute(pathname, item.href));
}
