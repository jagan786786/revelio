/** DTO: leads in and out. */
import { z } from "zod";
import { LEAD_STEPS, type Lead } from "../models/lead.model.js";

export const branchParams = z.object({ branchId: z.uuid("must be a branch id") });
export const leadsQuery = z.strictObject({ after: z.uuid("must be an enquiry id").optional() });
/** POST /v1/dealer/leads/:enquiryId/progress */
export const progressBody = z.strictObject({ step: z.enum(LEAD_STEPS) });
/** PUT /v1/dealer/leads/:enquiryId/assignee */
export const assigneeBody = z.strictObject({ membershipId: z.uuid().nullable() });
export const saleReportedEvent = z.object({ enquiryId: z.uuid() });

/** What became of it: only the buyer's yes makes it a sale. */
function saleOf({ saleReportedAt, purchaseAnswer }: Lead) {
  if (purchaseAnswer === true) return "confirmed";
  if (purchaseAnswer === false) return "denied";
  return saleReportedAt ? "reported" : null;
}

export function toLeadJson(lead: Lead) {
  return {
    id: lead.id,
    branchId: lead.branchId,
    variantId: lead.variantId,
    variantName: lead.variantName,
    buyerName: lead.buyerName,
    preferredContact: lead.preferredContact,
    message: lead.message,
    status: lead.status,
    createdAt: lead.createdAt.toISOString(),
    contactedAt: lead.contactedAt?.toISOString() ?? null,
    sale: saleOf(lead),
    assignedTo: lead.assignedTo,
    quoteRequestId: lead.quoteRequestId,
  };
}

const COLUMNS: readonly [string, (lead: Lead) => string][] = [
  ["Reference", (lead) => lead.id.slice(0, 8).toUpperCase()],
  ["Received", (lead) => lead.createdAt.toISOString()],
  ["Car", (lead) => lead.variantName],
  ["Buyer", (lead) => lead.buyerName],
  ["Prefers", (lead) => lead.preferredContact],
  ["Status", (lead) => lead.status],
  ["Contacted", (lead) => lead.contactedAt?.toISOString() ?? ""],
  ["Sale", (lead) => saleOf(lead) ?? ""],
  ["Handled by", (lead) => lead.assignedTo?.name ?? ""],
];

/** Without numbers: those are asked for one by one, on record. */
export function toLeadsCsv(leads: readonly Lead[]): string {
  const rows = [
    COLUMNS.map(([title]) => title),
    ...leads.map((l) => COLUMNS.map(([, of]) => of(l))),
  ];
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Quoted, and never a formula: a buyer chose their own name. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}
