/** DTO: test drives in and out. */
import { z } from "zod";
import {
  buyerContactFields,
  isoDate,
  pincode,
  variantId,
} from "../../../shared/validation/fields.js";
import { CHANGES, type Appointment, type TestDrive } from "../models/test-drive.model.js";

/** GET /v1/test-drive-slots */
export const slotsQuery = z.strictObject({ variantId, pincode });
/** POST /v1/test-drives */
export const bookingBody = z.strictObject({
  slotId: z.uuid("must be a slot id"),
  ...buyerContactFields,
});
export const testDriveParams = z.object({ testDriveId: z.uuid("must be a test drive id") });

const version = z.number().int().positive();
/** PATCH /v1/test-drives/:testDriveId */
export const changeBody = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("cancel"), version }),
  z.strictObject({ action: z.literal("reschedule"), version, slotId: z.uuid("must be a slot id") }),
]);
/** PATCH /v1/dealer/test-drives/:testDriveId */
export const branchChangeBody = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("cancel"),
    version,
    reason: z.string().trim().min(3, "say why: the buyer reads it").max(300),
  }),
  z.strictObject({ action: z.literal("done"), version }),
  z.strictObject({ action: z.literal("no_show"), version }),
]);

export const branchParams = z.object({ branchId: z.uuid("must be a branch id") });
export const carParams = branchParams.extend({ demoCarId: z.uuid("must be a demo car id") });
export const slotParams = branchParams.extend({ slotId: z.uuid("must be a slot id") });
export const demoCarBody = z.strictObject({ variantId, label: z.string().trim().min(2).max(60) });
export const newSlotsBody = z.strictObject({
  demoCarId: z.uuid("must be a demo car id"),
  startsAt: z
    .array(z.iso.datetime({ offset: true }).transform((at) => new Date(at)))
    .min(1)
    .max(60),
  minutes: z.number().int().min(15).max(180),
});
/** Both days included, as India counts them. */
export const appointmentsQuery = z
  .strictObject({ from: isoDate, to: isoDate })
  .refine(({ from, to }) => from <= to, { path: ["to"], error: "can't be before the start" })
  .refine(({ from, to }) => (Date.parse(to) - Date.parse(from)) / 86_400_000 <= 31, {
    path: ["to"],
    error: "at most a month",
  });
export const assigneeBody = z.strictObject({ membershipId: z.uuid().nullable() });

/** The stored event, checked when it is read back. */
export const changedEvent = z.object({
  testDriveId: z.uuid(),
  version,
  change: z.enum(CHANGES),
});

export const toTestDriveJson = ({ startsAt, endsAt, ...rest }: TestDrive) => ({
  ...rest,
  startsAt: startsAt.toISOString(),
  endsAt: endsAt.toISOString(),
});
export const toAppointmentJson = ({ startsAt, endsAt, ...rest }: Appointment) => ({
  ...rest,
  startsAt: startsAt.toISOString(),
  endsAt: endsAt.toISOString(),
});
