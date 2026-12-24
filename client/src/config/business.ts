/**
 * Who runs FairQuote, for the privacy policy and the terms. By law they name a real business and
 * a person to write to, so without these four the real app has no such pages and no links to them.
 */
const details = {
  name: process.env.NEXT_PUBLIC_BUSINESS_NAME?.trim() ?? "",
  address: process.env.NEXT_PUBLIC_BUSINESS_ADDRESS?.trim() ?? "",
  /** Who answers questions and complaints about personal data. */
  contactPerson: process.env.NEXT_PUBLIC_GRIEVANCE_OFFICER?.trim() ?? "",
  contactEmail: process.env.NEXT_PUBLIC_GRIEVANCE_EMAIL?.trim() ?? "",
};

export type Business = typeof details;

export const business: Business | null = Object.values(details).every(Boolean) ? details : null;
