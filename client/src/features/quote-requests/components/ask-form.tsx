"use client";

import { MessagesSquare } from "lucide-react";

import { NoneHere } from "@/components/shared/none-here";
import { OwnerTypeField } from "@/components/shared/owner-type-field";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { routes } from "@/config/navigation";
import { CarAndPlace } from "@/features/purchase";
import { purchaseHref } from "@/lib/purchase-link";
import type { EligibleBranch } from "@/services/fairquote";
import { MAX_SHOWROOMS, useAskForm, type AskFormState } from "../hooks/use-ask-form";
import { DEADLINES, describeAvailability } from "../lib/state";

export function AskForm({ onAsked }: { onAsked: (id: string) => void }) {
  return <AskFormView state={useAskForm(onAsked)} />;
}

/** What, by when, and from whom: as useAskForm() says. Nothing here says who is asking. */
export function AskFormView({ state }: { state: AskFormState }) {
  const { purchase, setPurchase, hasExchange, setHasExchange, hours, setHours } = state;
  const { showrooms, branchIds, pick, sending, send } = state;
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
          <legend className="text-sm font-medium">Which showrooms? (up to {MAX_SHOWROOMS})</legend>
          {showrooms.loading && <p className="text-sm text-muted-foreground">Looking…</p>}
          {showrooms.error && (
            <p role="alert" className="text-sm text-destructive">
              {showrooms.error}
            </p>
          )}
          {showrooms.found?.length === 0 && (
            <NoneHere
              href={purchaseHref(routes.compare, purchase)}
              action="See the prices we collected"
            >
              No showroom near this pincode answers private requests for this car yet. You can
              compare their prices and ring them yourself.
            </NoneHere>
          )}
          <ul className="divide-y rounded-lg border empty:hidden">
            {showrooms.found?.map((branch) => (
              <Choice
                key={branch.branchId}
                branch={branch}
                checked={branchIds.includes(branch.branchId)}
                disabled={branchIds.length >= MAX_SHOWROOMS}
                onChange={(on) => pick(branch.branchId, on)}
              />
            ))}
          </ul>
        </fieldset>
        <Button type="submit" disabled={sending || branchIds.length === 0}>
          {sending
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
