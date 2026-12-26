import type { ApiRequest } from "../http/request";
import type { FairPriceInput } from "../pricing/pricing.types";
import type {
  Appointment,
  BranchSlots,
  BranchTestDriveChange,
  DemoCar,
  NewSlots,
  TestDrive,
  TestDriveSlot,
} from "./test-drives.types";

const mine = "/v1/test-drives";
const one = (id: string) => `${mine}/${encodeURIComponent(id)}`;
const booking = (id: string) => `/v1/dealer/test-drives/${encodeURIComponent(id)}`;
const branch = (id: string) => `/v1/dealer/branches/${encodeURIComponent(id)}`;

export function createTestDrivesApi(request: ApiRequest) {
  const listed = async <T>(path: string) => (await request<{ data: T[] }>(path)).data;
  const remove = (path: string) => request<void>(path, undefined, { method: "DELETE" });
  return {
    findTestDriveSlots: ({ variantId, pincode }: Pick<FairPriceInput, "variantId" | "pincode">) =>
      listed<BranchSlots>(
        `/v1/test-drive-slots?${new URLSearchParams({ variantId, pincode }).toString()}`,
      ),
    listTestDrives: () => listed<TestDrive>(mine),
    /** Free times this booking can move to: same showroom, same car. */
    listOtherSlots: (id: string) => listed<TestDriveSlot>(`${one(id)}/slots`),
    /** Only sent after the buyer ticked the consent box (the form requires it). */
    bookTestDrive: (
      input: { slotId: string; buyerName: string; phone: string },
      key: string,
    ): Promise<TestDrive> =>
      request(mine, { ...input, consent: true }, { headers: { "idempotency-key": key } }),
    cancelTestDrive: (id: string, version: number): Promise<TestDrive> =>
      request(one(id), { action: "cancel", version }, { method: "PATCH" }),
    moveTestDrive: (id: string, version: number, slotId: string): Promise<TestDrive> =>
      request(one(id), { action: "reschedule", version, slotId }, { method: "PATCH" }),

    listDemoCars: (branchId: string) => listed<DemoCar>(`${branch(branchId)}/demo-cars`),
    addDemoCar: (branchId: string, car: { variantId: string; label: string }) =>
      request<{ id: string }>(`${branch(branchId)}/demo-cars`, car),
    withdrawDemoCar: (branchId: string, id: string) =>
      remove(`${branch(branchId)}/demo-cars/${encodeURIComponent(id)}`),
    addSlots: (branchId: string, slots: NewSlots) =>
      request<{ added: number }>(`${branch(branchId)}/slots`, slots),
    withdrawSlot: (branchId: string, id: string) =>
      remove(`${branch(branchId)}/slots/${encodeURIComponent(id)}`),
    listAppointments: (branchId: string, from: string, to: string) =>
      listed<Appointment>(
        `${branch(branchId)}/appointments?${new URLSearchParams({ from, to }).toString()}`,
      ),
    changeAppointment: (id: string, change: BranchTestDriveChange) =>
      request<void>(booking(id), change, { method: "PATCH" }),
    /** The buyer's number. Who asked is logged. */
    viewAppointmentContact: (id: string) =>
      request<{ phone: string }>(`${booking(id)}/contact`, {}),
    assignAppointment: (id: string, membershipId: string | null) =>
      request<void>(`${booking(id)}/assignee`, { membershipId }, { method: "PUT" }),
  };
}
