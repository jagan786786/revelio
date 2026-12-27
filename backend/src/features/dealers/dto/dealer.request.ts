/** DTO (in): what valid dealer requests look like. */
import { z } from "zod";
import { isoDate, showroomId } from "../../../shared/validation/fields.js";
import { isGstin } from "../engine/gstin.js";
import { BRANCH_DECISIONS, DEALER_DECISIONS, DEALER_STATUSES } from "../models/dealer.model.js";

const personName = z.string().trim().min(2).max(80);
const evidenceRef = z.string().trim().min(3).max(500);
const reason = z.string().trim().min(3).max(300).nullable().default(null);

/** POST /v1/dealer-applications */
export const applicationBody = z.strictObject({
  businessName: z.string().trim().min(2).max(120),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .refine(isGstin, "isn't a GSTIN: check it for a typing mistake"),
  contactName: personName,
  /** A mobile or an office line. */
  contactPhone: z
    .string()
    .transform((value) => `+91${value.replace(/[\s-]/g, "").replace(/^(\+91|0)/, "")}`)
    .pipe(z.string().regex(/^\+91[0-9]{10}$/, "must be a 10-digit Indian number")),
  /** Where the papers can be seen: a link or a reference. Never the papers themselves. */
  evidenceRef,
});

/** POST /v1/dealer/branches */
export const branchBody = z.strictObject({ showroomId, evidenceRef });
/** GET /v1/dealer/showrooms */
export const showroomSearch = z.strictObject({ q: z.string().trim().min(2).max(80) });

/** POST /v1/dealer/branches/:branchId/invitations */
export const invitationBody = z.strictObject({
  name: personName,
  role: z.enum(["manager", "agent"]),
});
/** POST /v1/dealer/memberships */
export const joinBody = z.strictObject({ code: z.string().trim().min(8).max(80) });

export const branchParams = z.object({ branchId: z.uuid("must be a branch id") });
export const memberParams = branchParams.extend({ membershipId: z.uuid("must be a member id") });
export const invitationParams = branchParams.extend({
  invitationId: z.uuid("must be an invitation id"),
});

/** GET /v1/dealer/branches/:branchId/report. Both days included. */
export const reportQuery = z
  .strictObject({ from: isoDate, to: isoDate })
  .refine(({ from, to }) => from <= to, { path: ["to"], error: "can't be before the start" })
  .refine(({ from, to }) => (Date.parse(to) - Date.parse(from)) / 86_400_000 <= 366, {
    path: ["to"],
    error: "at most a year",
  });

/** GET /v1/admin/dealer-applications */
export const applicationsQuery = z.strictObject({
  status: z.enum(DEALER_STATUSES).optional(),
  after: z.uuid("must be an application id").optional(),
});
export const applicationParams = z.object({ dealerId: z.uuid("must be an application id") });

const version = z.number().int().positive();
const needsReason = (body: { decision: string; reason: string | null }) =>
  body.decision === "approved" || body.reason !== null;
/** Whoever approves says what they looked at: the activity log keeps it. */
const checked = z.string().trim().min(10).max(300).nullable().default(null);
const needsCheck = (body: { decision: string; checked: string | null }) =>
  (body.decision === "approved") === (body.checked !== null);
const CHECKED = { path: ["checked"], error: "when approving, and only then: how you checked it" };
const REASON = { path: ["reason"], error: "say why: the dealer reads it" };
/** POST /v1/admin/dealer-applications/:dealerId/decision */
export const dealerDecisionBody = z
  .strictObject({ decision: z.enum(DEALER_DECISIONS), reason, checked, version })
  .refine(needsReason, REASON)
  .refine(needsCheck, CHECKED);
/** POST /v1/admin/dealer-branches/:branchId/decision */
export const branchDecisionBody = z
  .strictObject({ decision: z.enum(BRANCH_DECISIONS), reason, checked, version })
  .refine(needsReason, REASON)
  .refine(needsCheck, CHECKED);

/** The stored events, checked when they are read back. */
export const dealerDecidedEvent = z.object({
  dealerId: z.uuid(),
  status: z.enum(DEALER_STATUSES),
  version,
});
export const branchDecidedEvent = z.object({
  branchId: z.uuid(),
  status: z.enum(["pending", "approved", "rejected"]),
  version,
});
