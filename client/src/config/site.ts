export const siteConfig = {
  name: "FairQuote",
  tagline: "Buy your next car with confidence",
  description:
    "Check a dealer's car quote against fair prices, local showrooms, and the charges you can refuse.",
  region: "Hyderabad",
  state: "Telangana",
  stateCode: "TG",
  /** The public product website (the fairquote-app repo). Unset hides the link. */
  websiteUrl: process.env.NEXT_PUBLIC_SITE_URL || null,
} as const;
