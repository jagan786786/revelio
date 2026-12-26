import type { Assignee } from "../dealers/dealers.types";

export type TestDriveSlot = { id: string; startsAt: string; endsAt: string; car: string };
/** A showroom near the buyer, with the times still free. */
export type BranchSlots = {
  branchId: string;
  showroomId: string;
  showroomName: string;
  address: string;
  area: string;
  distanceKm: number;
  slots: TestDriveSlot[];
};

export type TestDriveStatus = "confirmed" | "cancelled" | "done" | "no_show";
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
  startsAt: string;
  endsAt: string;
  status: TestDriveStatus;
  cancelledBy: "buyer" | "branch" | null;
  reason: string | null;
  version: number;
};

export type DemoCar = { id: string; variantId: string; variantName: string; label: string };
export type NewSlots = { demoCarId: string; startsAt: string[]; minutes: number };
export type Appointment = {
  slotId: string;
  startsAt: string;
  endsAt: string;
  demoCarId: string;
  car: string;
  variantName: string;
  booking: {
    id: string;
    buyerName: string;
    status: TestDriveStatus;
    version: number;
    assignedTo: Assignee;
  } | null;
};
export type BranchTestDriveChange =
  | { action: "cancel"; version: number; reason: string }
  | { action: "done" | "no_show"; version: number };
