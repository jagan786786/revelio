/**
 * MODEL: test drives. A branch has demo cars and puts up fixed times for them (slots); a buyer takes
 * one. Moments are UTC in storage and in the API; screens and messages show them in Asia/Kolkata.
 */
export const TEST_DRIVE_STATUSES = ["confirmed", "cancelled", "done", "no_show"] as const;
export type TestDriveStatus = (typeof TEST_DRIVE_STATUSES)[number];

/** How many one buyer can have ahead of them: a time taken is a time nobody else gets. */
export const MAX_UPCOMING = 3;

export type NewBooking = { slotId: string; buyerName: string; phone: string };

export type OpenSlot = { id: string; startsAt: string; endsAt: string; car: string };
/** GET /v1/test-drive-slots: a showroom near the buyer, with the times still free. */
export type BranchSlots = {
  branchId: string;
  showroomId: string;
  showroomName: string;
  address: string;
  area: string;
  distanceKm: number;
  slots: OpenSlot[];
};

/** As its buyer has it. */
export type TestDrive = {
  id: string;
  branchId: string;
  showroomId: string;
  showroomName: string;
  showroomAddress: string;
  showroomPhone: string;
  variantId: string;
  variantName: string;
  slotId: string;
  startsAt: Date;
  endsAt: Date;
  status: TestDriveStatus;
  cancelledBy: "buyer" | "branch" | null;
  reason: string | null;
  version: number;
};

export type DemoCar = { id: string; variantId: string; variantName: string; label: string };
export type NewSlots = { demoCarId: string; startsAt: Date[]; minutes: number };

/** One time at a branch, and who has it (never their number: that is asked for, and logged). */
export type Appointment = {
  slotId: string;
  startsAt: Date;
  endsAt: Date;
  demoCarId: string;
  car: string;
  variantName: string;
  booking: {
    id: string;
    buyerName: string;
    status: TestDriveStatus;
    version: number;
    assignedTo: { membershipId: string; name: string | null } | null;
  } | null;
};

/** What the rules look at (engine/booking-rules.ts), with the rows locked. */
export type BookingFacts = { status: TestDriveStatus; version: number; startsAt: Date };
export type SlotFacts = { startsAt: Date; bookable: boolean };

/** Tells both sides. `version` is the booking's: a later change tells its own story. */
export const TEST_DRIVE_CHANGED = "test_drive.changed";
export const CHANGES = ["booked", "moved", "cancelled_by_buyer", "cancelled_by_branch"] as const;
export type TestDriveChange = (typeof CHANGES)[number];
export type TestDriveChanged = { testDriveId: string; version: number; change: TestDriveChange };
export type TestDriveNews = {
  userId: string;
  branchId: string;
  assignedTo: string | null;
  showroomName: string;
  variantName: string;
  startsAt: Date;
  reason: string | null;
};
