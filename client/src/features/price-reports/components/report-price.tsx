"use client";

import { CheckCircle2, Flag } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { SelectField, TextField } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { routes } from "@/config/navigation";
import { RequirePermission } from "@/features/account";
import { formatRupees } from "@/lib/format";
import { isLiveApi, type ReportSubject } from "@/services/fairquote";
import { useReportPrice } from "../hooks/use-report-price";

/** "Is an amount wrong?": reports one of the amounts on the page it is on. */
export function ReportPrice({ subject }: { subject: ReportSubject }) {
  if (!isLiveApi() || subject.amounts.length === 0) return null;
  return (
    <RequirePermission permission="price-reports:own">
      <ReportForm subject={subject} />
    </RequirePermission>
  );
}

function ReportForm({ subject }: { subject: ReportSubject }) {
  const [open, setOpen] = useState(false);
  const { form, onSubmit, sending, receipt } = useReportPrice(subject);

  if (receipt) {
    return (
      <p role="status" className="flex items-start gap-2 text-sm">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
        <span>
          Thank you. Your reference is <strong>{receipt.reference}</strong>. We’ll tell you what we
          find; you can also follow it under{" "}
          <Link href={routes.priceReports} className="font-semibold text-primary hover:underline">
            Reported prices
          </Link>
          .
        </span>
      </p>
    );
  }
  if (!open) {
    return (
      <Button variant="ghost" size="sm" className="-ml-3" onClick={() => setOpen(true)}>
        <Flag /> Is one of our amounts wrong?
      </Button>
    );
  }
  return (
    <Form {...form}>
      <form
        onSubmit={(event) => void onSubmit(event)}
        className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2"
        aria-label="Report a wrong amount"
        noValidate
      >
        <SelectField
          control={form.control}
          name="code"
          label="Which amount?"
          placeholder="Choose one"
          options={subject.amounts.map((one) => ({
            value: one.code,
            label: `${one.label}: ${formatRupees(one.amount)}`,
          }))}
        />
        <TextField
          control={form.control}
          name="expected"
          label="What should it be? (₹, optional)"
          inputMode="numeric"
        />
        <TextField
          control={form.control}
          name="message"
          label="How do you know? (optional)"
          placeholder="It says so on the invoice I got yesterday"
          description="Leave out names and phone numbers."
          className="sm:col-span-2"
        />
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" disabled={sending}>
            {sending ? "Sending…" : "Send report"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
