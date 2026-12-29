export const siteConfig = {
  name: "FairQuote",
  tagline: "Buy your next car with confidence",
  description:
    "Check a dealer's car quote against fair prices, local showrooms, and the charges you can refuse.",
  /** Pincodes a buyer can choose, rounded down (backend/data/places; a test compares them). */
  pincodes: 12_000,
  /** Whose courts decide disputes (the terms of use). Not where we have prices. */
  courts: "Hyderabad",
  /** The public product website (the fairquote-app repo). Unset hides the link. */
  websiteUrl: process.env.NEXT_PUBLIC_SITE_URL || null,
} as const;
