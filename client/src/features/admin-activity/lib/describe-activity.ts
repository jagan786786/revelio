/** The activity log in words. An action without words here is shown by its own name. */
import { formatRupees } from "@/lib/format";
import type { ActivityEntity, ActivityEntry } from "@/services/fairquote";

export const entityLabel: Record<ActivityEntity, string> = {
  price: "Prices",
  quote: "Quotes",
  showroom: "Showrooms",
  car: "Cars",
  enquiry: "Enquiries",
  price_report: "Price reports",
  area: "Areas",
  tax_rule: "Tax rules",
  insurance_band: "Insurance",
  team_member: "Team",
  dealer: "Dealers",
  test_drive: "Test drives",
  market_review: "Unusual prices",
  purchase_report: "Paid prices",
};

const ACTION: Record<string, string> = {
  "price.published": "Published a price",
  "price.corrected": "Corrected a price",
  "price.withdrawn": "Withdrew a price",
  "quote.published": "Recorded a quote",
  "quote.corrected": "Corrected a quote",
  "quote.withdrawn": "Withdrew a quote",
  "quote.approved": "Approved a quote",
  "quote.rejected": "Rejected a quote",
  "showroom.added": "Added a showroom",
  "showroom.whatsapp_confirmed": "Confirmed a showroom’s WhatsApp number",
  "showroom.email_confirmed": "Confirmed a showroom’s email address",
  "showroom.updated": "Changed a showroom",
  "car.added": "Added a car",
  "car.updated": "Changed a car",
  "car.photo_added": "Added a car’s photo",
  "car.photo_first": "Put a car’s photo first",
  "car.photo_removed": "Took down a car’s photo",
  "enquiry.sent": "Passed an enquiry to its showroom",
  "enquiry.email_failed": "An enquiry email to a showroom didn’t arrive",
  "enquiry.closed": "Closed an enquiry",
  "enquiry.reopened": "Reopened an enquiry",
  "enquiry.contact_viewed": "Viewed a buyer’s number",
  "price_report.in_review": "Started checking a reported price",
  "price_report.corrected": "Corrected a reported price",
  "price_report.not_changed": "Kept a reported price",
  "area.state_added": "Opened a state",
  "area.rto_added": "Added an RTO",
  "area.pincode_added": "Opened a pincode",
  "area.pincode_updated": "Changed a pincode",
  "tax_rule.added": "Added a tax rule",
  "tax_rule.replaced": "Changed a tax rule",
  "tax_rule.reviewed": "Checked a tax rule against its source",
  "tax_rule.undone": "Undid a tax rule change",
  "insurance_band.replaced": "Changed the insurance range",
  "insurance_band.undone": "Undid an insurance range change",
  "dealer.approved": "Approved a dealer",
  "dealer.rejected": "Rejected a dealer",
  "dealer.suspended": "Suspended a dealer",
  "dealer.branch_approved": "Approved a dealer’s showroom",
  "dealer.branch_rejected": "Rejected or ended a dealer’s showroom",
  "dealer.member_joined": "Joined a dealer’s branch",
  "dealer.member_removed": "Was taken off a dealer’s branch",
  "dealer.leads_exported": "Downloaded a branch’s enquiries",
  "test_drive.contact_viewed": "Viewed the number on a test drive",
  "market_review.kept": "Kept an unusual price",
  "market_review.excluded": "Left an unusual price out of the figures",
  "purchase_report.approved": "Approved a paid price",
  "purchase_report.check_again": "Put a paid price back for checking",
  "purchase_report.rejected": "Rejected a paid price",
  "area.rto_updated": "Changed an RTO",
  "team_member.role_requested": "Asked to change someone’s role (not finished)",
  "team_member.role_failed": "Asked to change someone’s role, but it didn’t happen",
  "team_member.role_unresolved": "Asked to change someone’s role; check what they have now",
  "team_member.role_changed": "Changed someone’s role",
};

export const describeAction = (action: string) => ACTION[action] ?? action;

/** The facts worth seeing at a glance: what it was about, amounts, and the reason given. */
export function describeDetails({ entity, entityId, details }: ActivityEntry): string {
  const text = (key: string) => (typeof details[key] === "string" ? details[key] : null);
  const rupees = (key: string) =>
    typeof details[key] === "number" ? formatRupees(Math.round(details[key] / 100)) : null;
  const change =
    details.fromPaise !== undefined ? `${rupees("fromPaise")} to ${rupees("toPaise")}` : null;
  const about = {
    price: [text("variantId"), text("stateCode"), change ?? rupees("amountPaise")],
    quote: [text("showroomId"), text("variantId"), rupees("totalPaise")],
    showroom: [text("name") ?? entityId, text("area")],
    car: [text("brand"), text("model"), text("name") ?? entityId],
    enquiry: [
      `ref ${entityId.slice(0, 8).toUpperCase()}`,
      text("via") === "email" && "by automatic email",
      text("via") === "portal" && "by the dealer",
    ],
    price_report: [text("reference")],
    area: [entityId, text("locality") ?? text("name")],
    tax_rule: [text("component")?.replaceAll("_", " "), text("source")],
    insurance_band: [text("stateCode"), text("source")],
    dealer: [`ref ${entityId.slice(0, 8).toUpperCase()}`, text("showroomId"), text("role")],
    test_drive: [`ref ${entityId.slice(0, 8).toUpperCase()}`],
    market_review: [
      text("sourceType")?.replaceAll("_", " "),
      `ref ${entityId.slice(0, 8).toUpperCase()}`,
    ],
    purchase_report: [`ref ${entityId.slice(0, 8).toUpperCase()}`],
    team_member: [text("from") && `${text("from")} to ${text("to")}`],
  }[entity];
  const reason = text("reason");
  const checked = text("checked");
  return [
    ...about,
    reason && `reason: ${reason.replaceAll("_", " ")}`,
    checked && `checked: ${checked}`,
  ]
    .filter(Boolean)
    .join(" · ");
}
