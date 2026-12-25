"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FolderHeart } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch, type Control } from "react-hook-form";

import { TextField } from "@/components/shared/form-fields";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Form, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { RequirePermission } from "@/features/account";
import { formatRupees } from "@/lib/format";
import { isLiveApi, type PriceLine, type QuoteCheck, type SavedQuote } from "@/services/fairquote";
import { useSaveQuote } from "../hooks/use-saved-quotes";
import {
  listableLines,
  quoteDetailsSchema,
  startingValues,
  toDetails,
  type QuoteDetailsValues,
} from "../lib/schema";

type SaveQuoteProps = {
  /** The audited quote. */
  check: QuoteCheck;
  /** Saves the next version of this one instead of a new quote. */
  revising?: SavedQuote | undefined;
  onSaved: (saved: SavedQuote) => void;
};

/** "Save this quote": with the name, dates and discounts from the dealer's paper. */
export function SaveQuote(props: SaveQuoteProps) {
  if (!isLiveApi()) return null;
  return (
    <RequirePermission permission="saved-quotes:own">
      <SaveQuoteCard {...props} />
    </RequirePermission>
  );
}

function SaveQuoteCard({ check, revising, onSaved }: SaveQuoteProps) {
  const [open, setOpen] = useState(revising !== undefined);
  const save = useSaveQuote(revising, onSaved);
  const form = useForm<QuoteDetailsValues>({
    resolver: zodResolver(quoteDetailsSchema),
    defaultValues: startingValues(check, revising),
  });
  const submit = form.handleSubmit((values) => save.mutate({ check, details: toDetails(values) }));

  return (
    <SectionCard
      id="save-quote"
      icon={FolderHeart}
      title={
        revising ? `Save as version ${String(revising.currentVersion + 1)}` : "Keep this quote"
      }
      description={
        revising
          ? `The versions of “${revising.name}” before this stay as they are.`
          : "Only you can see it. Open it on any device, and compare it with other dealers’ quotes."
      }
    >
      {!open ? (
        <Button onClick={() => setOpen(true)}>
          <FolderHeart /> Save quote
        </Button>
      ) : (
        <Form {...form}>
          <form
            onSubmit={(event) => void submit(event)}
            className="grid gap-4 sm:grid-cols-2"
            aria-label="Save this quote"
            noValidate
          >
            <TextField
              control={form.control}
              name="name"
              label="Name"
              placeholder="Second offer, after talking"
            />
            <TextField
              control={form.control}
              name="dealerName"
              label="Dealer (optional)"
              placeholder="As on the quote"
            />
            <TextField
              control={form.control}
              name="quotedOn"
              label="Date on the quote"
              type="date"
            />
            <TextField
              control={form.control}
              name="expiresOn"
              label="Valid until (optional)"
              type="date"
            />
            <ListedLines control={form.control} lines={listableLines(check)} />
            <fieldset className="space-y-3 sm:col-span-2">
              <legend className="text-sm font-medium">Discounts not yet in these amounts</legend>
              <div className="grid gap-4 sm:grid-cols-3">
                <TextField
                  control={form.control}
                  name="cash"
                  label="For everyone (₹)"
                  inputMode="numeric"
                />
                <ConditionalDiscount
                  control={form.control}
                  kind="exchange"
                  label="Exchange bonus (₹)"
                />
                <ConditionalDiscount
                  control={form.control}
                  kind="corporate"
                  label="Corporate discount (₹)"
                />
              </div>
            </fieldset>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "Saving…" : revising ? "Save new version" : "Save quote"}
              </Button>
              {!revising && (
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </Form>
      )}
    </SectionCard>
  );
}

/** Which charges the paper lists: one that isn't there is missing, which isn't the same as ₹0. */
function ListedLines({
  control,
  lines,
}: {
  control: Control<QuoteDetailsValues>;
  lines: PriceLine[];
}) {
  return (
    <FormField
      control={control}
      name="listedLines"
      render={({ field }) => (
        <FormItem className="sm:col-span-2">
          <fieldset>
            <legend className="text-sm font-medium">Written on the dealer’s paper</legend>
            <p className="mt-1 text-xs text-muted-foreground">
              Untick a charge the quote doesn’t mention. It then counts as missing, not as free.
            </p>
            <div className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {lines.map((line) => (
                <label key={line.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={field.value.includes(line.id)}
                    onChange={(event) =>
                      field.onChange(
                        event.target.checked
                          ? [...field.value, line.id]
                          : field.value.filter((id) => id !== line.id),
                      )
                    }
                  />
                  <span className="min-w-0 flex-1">{line.label}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {formatRupees(line.dealerAmount)}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function ConditionalDiscount({
  control,
  kind,
  label,
}: {
  control: Control<QuoteDetailsValues>;
  kind: "exchange" | "corporate";
  label: string;
}) {
  const amount = useWatch({ control, name: kind });
  return (
    <div className="space-y-2">
      <TextField control={control} name={kind} label={label} inputMode="numeric" />
      {Number(amount) > 0 && (
        <FormField
          control={control}
          name={`${kind}Applies`}
          render={({ field }) => (
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={field.value}
                onChange={(event) => field.onChange(event.target.checked)}
              />
              I qualify for this
            </label>
          )}
        />
      )}
    </div>
  );
}
