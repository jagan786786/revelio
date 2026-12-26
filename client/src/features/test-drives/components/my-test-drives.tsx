"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock } from "lucide-react";
import { useState } from "react";

import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { usePurchase } from "@/features/purchase";
import { formatMoment } from "@/lib/dates";
import {
  testDrives,
  testDriveSlotsQuery,
  testDrivesQuery,
  type TestDrive,
} from "@/services/fairquote";
import { useTestDriveMutation } from "../hooks/use-test-drive-mutation";
import { SlotPicker } from "./slot-picker";

const STATUS = {
  confirmed: { label: "Booked", variant: "success" },
  cancelled: { label: "Cancelled", variant: "muted" },
  done: { label: "Done", variant: "muted" },
  no_show: { label: "Missed", variant: "warning" },
} as const;

export function MyTestDrives() {
  const { sessionId } = useAuth();
  const { data = [] } = useQuery({ ...testDrivesQuery(sessionId), enabled: Boolean(sessionId) });
  if (data.length === 0) return null;
  return (
    <SectionCard icon={CalendarClock} title="Yours" bodyClassName="p-0 sm:p-0">
      <ul className="divide-y">
        {data.map((drive) => (
          <Item key={drive.id} drive={drive} />
        ))}
      </ul>
    </SectionCard>
  );
}

function Item({ drive }: { drive: TestDrive }) {
  const [step, setStep] = useState<"cancel" | "move" | null>(null);
  const [now] = useState(() => Date.now());
  const cancel = useTestDriveMutation(
    () => testDrives().cancelTestDrive(drive.id, drive.version),
    "Test drive cancelled",
    () => setStep(null),
  );
  const { label, variant } = STATUS[drive.status];
  const ahead = drive.status === "confirmed" && Date.parse(drive.startsAt) > now;
  return (
    <li className="space-y-3 px-5 py-4 text-sm sm:px-6">
      <div>
        <h3 className="flex flex-wrap items-center gap-2 font-bold">
          {formatMoment(drive.startsAt)} <Badge variant={variant}>{label}</Badge>
        </h3>
        <p className="mt-0.5">
          {drive.variantName} at {drive.showroomName}
        </p>
        <p className="text-muted-foreground">
          {drive.showroomAddress},{" "}
          <a href={`tel:${drive.showroomPhone}`} className="font-semibold text-primary">
            {drive.showroomPhone}
          </a>
        </p>
        {drive.cancelledBy === "branch" && (
          <p className="mt-1">They cancelled it: {drive.reason}</p>
        )}
      </div>
      {ahead && step === null && (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setStep("move")}>
            Another time
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setStep("cancel")}>
            Cancel it
          </Button>
        </div>
      )}
      {ahead && step === "cancel" && (
        <div className="flex flex-wrap items-center gap-2">
          <span>Give this time back?</span>
          <Button
            size="sm"
            variant="destructive"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate(undefined)}
          >
            Yes, cancel it
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setStep(null)}>
            Keep it
          </Button>
        </div>
      )}
      {ahead && step === "move" && <Move drive={drive} onDone={() => setStep(null)} />}
    </li>
  );
}

/** Another time of the same car at the same showroom. Until it is taken, the old one stays booked. */
function Move({ drive, onDone }: { drive: TestDrive; onDone: () => void }) {
  const { sessionId } = useAuth();
  const { pincode } = usePurchase();
  const { data, isPending } = useQuery({
    ...testDriveSlotsQuery(sessionId, { variantId: drive.variantId, pincode }),
    enabled: Boolean(sessionId),
  });
  const move = useTestDriveMutation(
    (slotId: string) => testDrives().moveTestDrive(drive.id, drive.version, slotId),
    "Test drive moved",
    onDone,
  );
  const slots = data?.find((branch) => branch.branchId === drive.branchId)?.slots ?? [];
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <p>
        {isPending
          ? "Looking for times…"
          : slots.length > 0
            ? "Choose a new time:"
            : "They have no other free time now."}
      </p>
      <SlotPicker
        slots={slots}
        chosen={move.isPending ? (move.variables ?? null) : null}
        onChoose={(slot) => move.mutate(slot.id)}
      />
      <Button size="sm" variant="ghost" onClick={onDone}>
        Keep the old time
      </Button>
    </div>
  );
}
