import {
  BadgeCheck,
  BookOpenCheck,
  Briefcase,
  CalendarClock,
  Calculator,
  CarFront,
  CircleUser,
  FileCheck2,
  Flag,
  FolderHeart,
  Gauge,
  Handshake,
  Heart,
  History,
  IndianRupee,
  Info,
  Landmark,
  MapPinned,
  MessagesSquare,
  Receipt,
  Scale,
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
  cars: "/cars",
  compareCars: "/compare-cars",
  showrooms: "/showrooms",
  /** Where a buyer stands: what the dashboard used to be. */
  myPurchase: "/my-purchase",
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
  about: "/about",
  privacy: "/privacy",
  terms: "/terms",
} as const;

const item = (href: string, label: string, shortLabel: string, icon: LucideIcon): NavItem => ({
  ...{ href, label, shortLabel, icon },
});

/** The website's main links, in its header. */
export const siteNav: NavItem[] = [
  item(routes.cars, "New cars", "Cars", CarFront),
  item(routes.compareCars, "Compare cars", "Compare", Scale),
  item(routes.showrooms, "Showrooms", "Showrooms", Store),
  item(routes.quoteChecker, "Check a quote", "My quote", FileCheck2),
];

/** Beside them where there is room. */
export const aboutItem = item(routes.about, "About us", "About", Info);

/** What is this buyer's own. Needs a sign-in. */
export const myNav: NavItem[] = [
  item(routes.myPurchase, "My purchase", "Mine", CircleUser),
  item(routes.wishlist, "Shortlist", "Shortlist", Heart),
  item(routes.savedQuotes, "Saved quotes", "Saved", FolderHeart),
  item(routes.quoteRequests, "Private offers", "Offers", MessagesSquare),
  item(routes.testDrives, "Test drives", "Drives", CalendarClock),
  item(routes.negotiationPack, "Negotiation pack", "Pack", Handshake),
  item(routes.purchases, "What I paid", "Paid", Receipt),
  item(routes.priceReports, "Reported prices", "Reports", Flag),
  item(routes.settings, "Settings", "Settings", Settings),
];

/** A phone's bottom bar. */
export const siteTabs: NavItem[] = [...siteNav, myNav[0]!];

const toolNav: NavItem[] = [
  item(routes.calculator, "Fair price", "Price", IndianRupee),
  item(routes.compare, "Showrooms for one car", "Prices", Store),
  item(routes.budget, "Cars in my budget", "Budget", Wallet),
  item(routes.costs, "Loan and running cost", "Costs", Calculator),
  item(routes.market, "Price trends", "Trends", TrendingUp),
];
const methodItem = item(routes.howWeCalculate, "How we calculate", "Method", BookOpenCheck);
const forDealers = item(routes.dealer, "For dealers", "Dealer", Briefcase);

/** The footer has every page a buyer may want. */
export const footerNav: { title: string; items: NavItem[] }[] = [
  { title: "Buying a car", items: siteNav },
  { title: "Tools", items: toolNav },
  { title: "Yours", items: myNav.slice(0, 5) },
  { title: "FairQuote", items: [aboutItem, methodItem, forDealers] },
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

/** Under the staff's pages in their list. */
export const workNav: NavItem[] = [forDealers];

const allNav = [...siteNav, aboutItem, ...myNav, ...toolNav, methodItem, forDealers, ...adminNav];

const withPages = Object.values(routes).filter((route) => route !== routes.home);
/** Signing in and the old profile address, which leads to Settings. */
const OTHERS = ["/sign-in", "/sign-up", "/sso-callback", "/profile"];

/**
 * Whether there can be a page of ours at this address. Only a plainly written one can be "no": anything
 * else (coded letters, double slashes, "..") may still lead to a page, and counts as one.
 */
export function mayBeAPage(pathname: string): boolean {
  if (!/^(\/(?!\.+(\/|$))[a-z\d._~-]+)+\/?$/i.test(pathname)) return true;
  const path = pathname.toLowerCase();
  return [...withPages, ...OTHERS].some(
    (page) => path === page || path.startsWith(`${page}/`) || path === `${page}/`,
  );
}

export function isActiveRoute(pathname: string, href: string) {
  // Other pages live under the admin's home, so only the page itself counts.
  const under =
    href !== routes.home && href !== routes.adminHome && pathname.startsWith(`${href}/`);
  return pathname === href || under;
}

/** The nav item for the current page, for the top bar's title. */
export function navItemFor(pathname: string): NavItem | undefined {
  return allNav.find((item) => isActiveRoute(pathname, item.href));
}
