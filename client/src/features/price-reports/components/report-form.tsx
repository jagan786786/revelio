"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { SelectField, TextField } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { routes } from "@/config/navigation";
import { formatRupees } from "@/lib/format";
import type { ReportSubject } from "@/services/fairquote";
import { useReportPrice } from "../hooks/use-report-price";

/** The form, and then the receipt. Loaded when it is opened (report-price.tsx). */
export default function ReportForm({
  subject,
  closed,
}: {
  subject: ReportSubject;
  /**
   * What shows while it is closed, given what opens it again. The form stays mounted then: it holds
   * the key that stops a second send, and the receipt of one still on its way.
   */
  closed: (reopen: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(true);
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
  if (!open) return closed(() => setOpen(true));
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
