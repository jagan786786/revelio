"use client";

import { useAuth } from "@clerk/nextjs";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CalendarClock, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

import { ReasonPrompt } from "@/components/shared/reason-prompt";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { addDays, formatDay, formatMoment, todayInIndia } from "@/lib/dates";
import {
  appointmentsQuery,
  testDrives,
  type Appointment,
  type BranchTestDriveChange,
  type Workplace,
} from "@/services/fairquote";
import { useDealerMutation } from "../hooks/use-dealer-mutation";
import { AssigneeSelect } from "./assignee-select";
import { ListState } from "./list-state";
import { ShowNumber } from "./show-number";

/** A week at a time. */
export function AppointmentsCard({ workplace }: { workplace: Workplace }) {
  const { sessionId } = useAuth();
  const [from, setFrom] = useState(() => todayInIndia());
  const to = addDays(from, 6);
  const { branchId } = workplace;
  const week = useQuery({
    ...appointmentsQuery(sessionId, branchId, from, to),
    enabled: Boolean(sessionId),
    placeholderData: keepPreviousData,
  });
  const entries = week.data ?? [];
  return (
    <SectionCard
      icon={CalendarClock}
      title="Calendar"
      description={`${formatDay(from)} to ${formatDay(to)}, Indian time`}
      aside={
        <div className="flex gap-1">
          <Button
            size="icon"
            variant="ghost"
            aria-label="The week before"
            onClick={() => setFrom(addDays(from, -7))}
          >
            <ChevronLeft />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="The week after"
            onClick={() => setFrom(addDays(from, 7))}
          >
            <ChevronRight />
          </Button>
        </div>
      }
      bodyClassName="p-0 sm:p-0"
    >
      <ListState
        loading={week.isPending}
        error={week.data ? null : week.error}
        empty={entries.length === 0}
        emptyText="Nothing this week."
      />
      <ul className="divide-y">
        {entries.map((entry) => (
          <Entry key={entry.slotId} entry={entry} workplace={workplace} />
        ))}
      </ul>
    </SectionCard>
  );
}

function Entry({ entry, workplace }: { entry: Appointment; workplace: Workplace }) {
  const { booking, slotId } = entry;
  const withdraw = useDealerMutation(
    () => testDrives().withdrawSlot(workplace.branchId, slotId),
    "Time taken down",
  );
  const [now] = useState(() => Date.now());
  const ahead = Date.parse(entry.startsAt) > now;
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 text-sm sm:px-6">
      <div>
        <h3 className="font-bold">{formatMoment(entry.startsAt)}</h3>
        <p className="text-muted-foreground">
          {entry.car}, {entry.variantName}
        </p>
      </div>
      {booking ? (
        <Booking booking={booking} ahead={ahead} workplace={workplace} />
      ) : (
        <div className="flex items-center gap-2">
          <Badge variant="muted">Free</Badge>
          {ahead && workplace.role !== "agent" && (
            <Button
              size="sm"
              variant="ghost"
              disabled={withdraw.isPending}
              onClick={() => withdraw.mutate()}
              aria-label={`Take down ${formatMoment(entry.startsAt)}, ${entry.car}`}
            >
              Take down
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function Booking({
  booking,
  ahead,
  workplace,
}: {
  booking: NonNullable<Appointment["booking"]>;
  ahead: boolean;
  workplace: Workplace;
}) {
  const { id, version, buyerName, status } = booking;
  const [cancelling, setCancelling] = useState(false);
  const change = useDealerMutation(
    (what: BranchTestDriveChange) => testDrives().changeAppointment(id, what),
    "Saved",
    () => setCancelling(false),
  );
  const finish = (action: "done" | "no_show", label: string) => (
    <Button
      size="sm"
      variant="outline"
      disabled={change.isPending}
      onClick={() => change.mutate({ action, version })}
    >
      {label}
    </Button>
  );
  return (
    <div className="space-y-2 sm:max-w-md">
      <p className="font-semibold">
        {buyerName} {status === "done" && <Badge variant="success">Done</Badge>}
        {status === "no_show" && <Badge variant="warning">Didn’t come</Badge>}
      </p>
      {status === "confirmed" && (
        <>
          <div className="flex flex-wrap gap-2">
            <ShowNumber
              buyerName={buyerName}
              view={() => testDrives().viewAppointmentContact(id)}
            />
            {ahead ? (
              <Button size="sm" variant="ghost" onClick={() => setCancelling(true)}>
                Cancel it
              </Button>
            ) : (
              <>
                {finish("done", "They came")}
                {finish("no_show", "Didn’t come")}
              </>
            )}
            <AssigneeSelect
              workplace={workplace}
              assignedTo={booking.assignedTo}
              what={`Who takes ${buyerName} out`}
              assign={(membershipId) => testDrives().assignAppointment(id, membershipId)}
            />
          </div>
          {cancelling && (
            <ReasonPrompt
              question={`${buyerName} reads the reason.`}
              confirmLabel="Cancel the test drive"
              pending={change.isPending}
              onConfirm={(reason) => change.mutate({ action: "cancel", version, reason })}
              onCancel={() => setCancelling(false)}
            />
          )}
        </>
      )}
    </div>
  );
}
