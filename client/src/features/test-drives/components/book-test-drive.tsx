"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { CarFront } from "lucide-react";
import { useState } from "react";

import { SectionCard } from "@/components/shared/section-card";
import { BuyerContactForm, useBuyerContact } from "@/features/enquiries";
import { CarAndPlace, usePurchase, usePurchaseParams } from "@/features/purchase";
import { useRetryKey } from "@/hooks/use-retry-key";
import { formatMoment } from "@/lib/dates";
import {
  testDrives,
  testDriveSlotsQuery,
  type BranchSlots,
  type TestDriveSlot,
} from "@/services/fairquote";
import { useTestDriveMutation } from "../hooks/use-test-drive-mutation";
import { SlotPicker } from "./slot-picker";

export function BookTestDrive() {
  const { sessionId } = useAuth();
  const usual = usePurchase();
  const { fromAddress, setPurchase } = usePurchaseParams();
  const purchase = { ...usual, ...fromAddress };
  const { data, error, isPending } = useQuery({
    ...testDriveSlotsQuery(sessionId, purchase),
    enabled: Boolean(sessionId),
  });
  return (
    <SectionCard icon={CarFront} title="Book one">
      <div className="space-y-5 text-sm">
        <CarAndPlace purchase={purchase} onChange={setPurchase} />
        {isPending && <p className="text-muted-foreground">Looking for times…</p>}
        {error && (
          <p role="alert" className="text-destructive">
            {error.message}
          </p>
        )}
        {data?.length === 0 && (
          <p className="text-muted-foreground">
            No showroom near this pincode has free times for this car now.
          </p>
        )}
        {data?.map((branch) => (
          <Branch key={branch.branchId} branch={branch} />
        ))}
      </div>
    </SectionCard>
  );
}

function Branch({ branch }: { branch: BranchSlots }) {
  const [slot, setSlot] = useState<TestDriveSlot | null>(null);
  const form = useBuyerContact();
  const keyFor = useRetryKey();
  const book = useTestDriveMutation(
    (input: { slotId: string; buyerName: string; phone: string }) =>
      testDrives().bookTestDrive(input, keyFor(input)),
    "Test drive booked",
    () => {
      setSlot(null);
      form.reset();
    },
  );
  return (
    <section className="space-y-3 rounded-lg border p-4" aria-label={branch.showroomName}>
      <div>
        <h3 className="font-bold">{branch.showroomName}</h3>
        <p className="text-muted-foreground">
          {branch.address}, {branch.distanceKm.toFixed(1)} km
        </p>
      </div>
      <SlotPicker slots={branch.slots} chosen={slot?.id ?? null} onChoose={setSlot} />
      {slot && (
        <BuyerContactForm
          form={form}
          recipient={branch.showroomName}
          about={`a test drive on ${formatMoment(slot.startsAt)}`}
          submitLabel="Book this time"
          sending={book.isPending}
          onCancel={() => setSlot(null)}
          onSubmit={form.handleSubmit(({ buyerName, phone }) =>
            book.mutate({ slotId: slot.id, buyerName, phone }),
          )}
        />
      )}
    </section>
  );
}
