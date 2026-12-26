/**
 * REPOSITORY (interface): slots and bookings. `check` always sees rows that are locked until the
 * change is stored, and throws if it isn't allowed; then nothing changes.
 */
import type {
  Appointment,
  BookingFacts,
  BranchSlots,
  DemoCar,
  NewBooking,
  NewSlots,
  OpenSlot,
  SlotFacts,
  TestDrive,
} from "../models/test-drive.model.js";

export type BranchChange = { action: "cancel"; reason: string } | { action: "done" | "no_show" };

export interface TestDriveRepository {
  openSlots(variantId: string, pincode: string, notBefore: Date): Promise<BranchSlots[]>;
  /** Free times this booking can move to. */
  otherSlots(userId: string, id: string, notBefore: Date): Promise<OpenSlot[]>;
  listMine(userId: string, limit: number): Promise<TestDrive[]>;
  findMine(userId: string, id: string): Promise<TestDrive | null>;
  book(
    userId: string,
    key: string,
    inputHash: string,
    booking: NewBooking,
    check: (slot: SlotFacts) => void,
  ): Promise<{ id: string; inputHash: string; created: boolean } | "no_slot" | "too_many">;
  /** False when it isn't theirs. Doing it again after it was done changes nothing. */
  cancel(
    userId: string,
    id: string,
    version: number,
    check: (booking: BookingFacts) => void,
  ): Promise<boolean>;
  /** To another time of the same car at the same branch. If that fails, the old time is kept. */
  reschedule(
    userId: string,
    id: string,
    move: { slotId: string },
    check: (booking: BookingFacts, slot: SlotFacts) => void,
  ): Promise<"moved" | "not_found" | "no_slot">;

  demoCars(userId: string, branchId: string): Promise<DemoCar[]>;
  /** Null: the branch doesn't sell it. */
  addDemoCar(
    userId: string,
    branchId: string,
    car: { variantId: string; label: string },
  ): Promise<string | null>;
  /** With its free times. */
  withdrawDemoCar(userId: string, branchId: string, id: string): Promise<boolean>;
  /** Null: no such car here. */
  addSlots(userId: string, branchId: string, slots: NewSlots): Promise<number | null>;
  withdrawSlot(userId: string, branchId: string, id: string): Promise<boolean>;
  appointments(userId: string, branchId: string, from: string, to: string): Promise<Appointment[]>;
  changeByBranch(
    userId: string,
    id: string,
    change: BranchChange,
    check: (booking: BookingFacts) => void,
  ): Promise<boolean>;
  /** Logged with who asked. */
  viewContact(userId: string, id: string): Promise<{ phone: string } | null>;
  assign(userId: string, id: string, membershipId: string | null): Promise<void>;
}
