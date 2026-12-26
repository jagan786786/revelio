/** SERVICE: booking a test drive, and the branch's calendar of them. */
import { RetryKeyReusedError } from "../../../shared/errors/idempotency.js";
import { contentHash } from "../../../shared/utils/content-hash.js";
import type { Clock } from "../../../shared/utils/time.js";
import {
  assertBookable,
  assertChangeable,
  assertFinishable,
  assertSlotTimes,
  BOOK_AHEAD_MINUTES,
} from "../engine/booking-rules.js";
import {
  CarNotSoldHereError,
  SlotNotBookableError,
  TestDriveNotFoundError,
  TooManyBookingsError,
} from "../errors/test-drive.errors.js";
import {
  MAX_UPCOMING,
  type Appointment,
  type BranchSlots,
  type DemoCar,
  type NewBooking,
  type NewSlots,
  type OpenSlot,
  type TestDrive,
} from "../models/test-drive.model.js";
import type { BranchChange, TestDriveRepository } from "../repositories/test-drive.repository.js";

const LIST_LIMIT = 50;

export class TestDriveService {
  constructor(
    private readonly repository: TestDriveRepository,
    private readonly clock: Clock,
    /** Somebody is to be told: the outbox has it. */
    private readonly onEvent: () => void = () => undefined,
  ) {}

  openSlots(variantId: string, pincode: string): Promise<BranchSlots[]> {
    return this.repository.openSlots(variantId, pincode, this.soonest());
  }

  /** Where this booking can move to. */
  async otherSlots(userId: string, id: string): Promise<OpenSlot[]> {
    await this.getMine(userId, id);
    return this.repository.otherSlots(userId, id, this.soonest());
  }

  listMine(userId: string): Promise<TestDrive[]> {
    return this.repository.listMine(userId, LIST_LIMIT);
  }

  async book(
    userId: string,
    key: string,
    booking: NewBooking,
  ): Promise<{ testDrive: TestDrive; created: boolean }> {
    const inputHash = contentHash(booking);
    const made = await this.repository.book(userId, key, inputHash, booking, (slot) => {
      assertBookable(slot, this.clock());
    });
    if (made === "too_many") throw new TooManyBookingsError(MAX_UPCOMING);
    if (made === "no_slot") throw new SlotNotBookableError();
    if (made.inputHash !== inputHash) throw new RetryKeyReusedError();
    this.onEvent();
    return { testDrive: await this.getMine(userId, made.id), created: made.created };
  }

  async cancel(userId: string, id: string, version: number): Promise<TestDrive> {
    const done = await this.repository.cancel(userId, id, version, (booking) => {
      assertChangeable(booking, version, this.clock());
    });
    if (!done) throw new TestDriveNotFoundError();
    this.onEvent();
    return this.getMine(userId, id);
  }

  async reschedule(
    userId: string,
    id: string,
    move: { version: number; slotId: string },
  ): Promise<TestDrive> {
    const result = await this.repository.reschedule(userId, id, move, (booking, slot) => {
      const now = this.clock();
      assertChangeable(booking, move.version, now);
      assertBookable(slot, now);
    });
    if (result === "not_found") throw new TestDriveNotFoundError();
    if (result === "no_slot") throw new SlotNotBookableError();
    this.onEvent();
    return this.getMine(userId, id);
  }

  demoCars(userId: string, branchId: string): Promise<DemoCar[]> {
    return this.repository.demoCars(userId, branchId);
  }

  async addDemoCar(userId: string, branchId: string, car: { variantId: string; label: string }) {
    const id = await this.repository.addDemoCar(userId, branchId, car);
    if (id === null) throw new CarNotSoldHereError();
    return { id };
  }

  async withdrawDemoCar(userId: string, branchId: string, id: string): Promise<void> {
    if (!(await this.repository.withdrawDemoCar(userId, branchId, id))) {
      throw new TestDriveNotFoundError("demo car");
    }
  }

  async addSlots(userId: string, branchId: string, slots: NewSlots): Promise<{ added: number }> {
    assertSlotTimes(slots.startsAt, this.clock());
    const added = await this.repository.addSlots(userId, branchId, slots);
    if (added === null) throw new TestDriveNotFoundError("demo car");
    return { added };
  }

  async withdrawSlot(userId: string, branchId: string, id: string): Promise<void> {
    if (!(await this.repository.withdrawSlot(userId, branchId, id))) {
      throw new TestDriveNotFoundError("time");
    }
  }

  appointments(
    userId: string,
    branchId: string,
    { from, to }: { from: string; to: string },
  ): Promise<Appointment[]> {
    return this.repository.appointments(userId, branchId, from, to);
  }

  async changeByBranch(
    userId: string,
    id: string,
    version: number,
    change: BranchChange,
  ): Promise<void> {
    const assertAllowed = change.action === "cancel" ? assertChangeable : assertFinishable;
    const done = await this.repository.changeByBranch(userId, id, change, (booking) => {
      assertAllowed(booking, version, this.clock());
    });
    if (!done) throw new TestDriveNotFoundError();
    this.onEvent();
  }

  async viewContact(userId: string, id: string): Promise<{ phone: string }> {
    const contact = await this.repository.viewContact(userId, id);
    if (!contact) throw new TestDriveNotFoundError();
    return contact;
  }

  async assign(userId: string, id: string, membershipId: string | null): Promise<void> {
    await this.repository.assign(userId, id, membershipId);
    this.onEvent();
  }

  private soonest(): Date {
    return new Date(this.clock().getTime() + BOOK_AHEAD_MINUTES * 60_000);
  }

  private async getMine(userId: string, id: string): Promise<TestDrive> {
    const found = await this.repository.findMine(userId, id);
    if (!found) throw new TestDriveNotFoundError();
    return found;
  }
}
