"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { MessagesSquare } from "lucide-react";
import { useState } from "react";

import { OwnerTypeField } from "@/components/shared/owner-type-field";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { CarAndPlace, usePurchase, usePurchaseParams } from "@/features/purchase";
import { eligibleBranchesQuery, type EligibleBranch } from "@/services/fairquote";
import { useAskShowrooms } from "../hooks/use-quote-requests";
import { DEADLINES, deadlineIn, describeAvailability } from "../lib/state";

const MAX = 5;

/** What, by when, and from whom. Nothing here says who is asking. */
export function AskForm({ onAsked }: { onAsked: (id: string) => void }) {
  const { sessionId } = useAuth();
  const usual = usePurchase();
  const { fromAddress, setPurchase } = usePurchaseParams();
  const purchase = { ...usual, ...fromAddress };
  const [hasExchange, setHasExchange] = useState(false);
  const [hours, setHours] = useState<(typeof DEADLINES)[number]["value"]>("48");
  const [picked, setPicked] = useState<string[]>([]);
  const [deadline, setDeadline] = useState<{ for: string; at: string } | null>(null);
  const branches = useQuery({
    ...eligibleBranchesQuery(sessionId, purchase),
    enabled: Boolean(sessionId),
  });
  const found = branches.data ?? [];
  // Another car or place: what was ticked there doesn't count here.
  const branchIds = picked.filter((id) => found.some((branch) => branch.branchId === id));
  const ask = useAskShowrooms((request) => onAsked(request.id));

  const send = () => {
    // A retry of the same request keeps its deadline, so that it stays the same request.
    const same = ask.isError && deadline?.for === hours ? deadline.at : deadlineIn(hours);
    setDeadline({ for: hours, at: same });
    ask.mutate({ ...purchase, hasExchange, branchIds, deadline: same });
  };
  return (
    <SectionCard icon={MessagesSquare} title="Ask for a price">
      <form
        aria-label="Ask for a price"
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <CarAndPlace purchase={purchase} onChange={setPurchase} />
        <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
          <OwnerTypeField
            value={purchase.ownerType}
            onChange={(ownerType) => setPurchase({ ownerType })}
          />
          <SegmentedControl
            label="Payment"
            value={purchase.payment}
            onValueChange={(payment) => setPurchase({ payment })}
            options={[
              { value: "cash", label: "Cash" },
              { value: "loan", label: "Loan" },
            ]}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={hasExchange} onCheckedChange={setHasExchange} />I have a car to trade in
        </label>
        <SegmentedControl
          label="They answer by"
          value={hours}
          onValueChange={setHours}
          options={[...DEADLINES]}
          className="max-sm:[&_[role=radiogroup]]:grid-flow-row"
        />
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Which showrooms? (up to {MAX})</legend>
          {branches.isPending && <p className="text-sm text-muted-foreground">Looking…</p>}
          {branches.error && (
            <p role="alert" className="text-sm text-destructive">
              {branches.error.message}
            </p>
          )}
          {branches.data && found.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No showroom near this pincode answers private requests for this car yet. The Showrooms
              page has the prices we collected.
            </p>
          )}
          <ul className="divide-y rounded-lg border empty:hidden">
            {found.map((branch) => (
              <Choice
                key={branch.branchId}
                branch={branch}
                checked={branchIds.includes(branch.branchId)}
                disabled={branchIds.length >= MAX}
                onChange={(on) =>
                  setPicked(
                    on
                      ? [...branchIds, branch.branchId]
                      : branchIds.filter((id) => id !== branch.branchId),
                  )
                }
              />
            ))}
          </ul>
        </fieldset>
        <Button type="submit" disabled={ask.isPending || branchIds.length === 0}>
          {ask.isPending
            ? "Sending…"
            : `Ask ${String(branchIds.length)} ${branchIds.length === 1 ? "showroom" : "showrooms"}`}
        </Button>
      </form>
    </SectionCard>
  );
}

function Choice({
  branch,
  checked,
  disabled,
  onChange,
}: {
  branch: EligibleBranch;
  checked: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <li>
      <label className="flex cursor-pointer items-center gap-3 p-3 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={checked}
          disabled={disabled && !checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="min-w-0 flex-1">
          <span className="font-semibold">{branch.showroomName}</span>
          <span className="block text-muted-foreground">
            {branch.area}, {branch.distanceKm} km
          </span>
        </span>
        <span className="text-xs text-muted-foreground">
          {describeAvailability(branch.availability)}
        </span>
      </label>
    </li>
  );
}
