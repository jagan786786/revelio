"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ClipboardCheck } from "lucide-react";
import { useForm } from "react-hook-form";

import { TextField } from "@/components/shared/form-fields";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { useRetryKey } from "@/hooks/use-retry-key";
import { dealers } from "@/services/fairquote";
import { useDealerMutation } from "../hooks/use-dealer-mutation";
import { applicationSchema, type ApplicationOutput, type ApplicationValues } from "../lib/schema";

export function ApplyForm() {
  const keyFor = useRetryKey();
  const form = useForm<ApplicationValues, unknown, ApplicationOutput>({
    resolver: zodResolver(applicationSchema),
    defaultValues: {
      ...{ businessName: "", gstin: "", contactName: "", contactPhone: "", evidenceRef: "" },
    },
  });
  const apply = useDealerMutation(
    (input: ApplicationOutput) => dealers().applyAsDealer(input, keyFor(input)),
    "We have your application",
  );
  const { control } = form;
  return (
    <SectionCard
      icon={ClipboardCheck}
      title="Sell through FairQuote"
      description="Tell us who you are. We check it, then you link your showrooms and invite your people."
    >
      <Form {...form}>
        <form
          aria-label="Apply as a dealer"
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(event) => void form.handleSubmit((input) => apply.mutate(input))(event)}
          noValidate
        >
          <TextField control={control} name="businessName" label="Registered business name" />
          <TextField control={control} name="gstin" label="GSTIN" placeholder="36ABCDE1234F1Z5" />
          <TextField control={control} name="contactName" label="Who should we talk to?" />
          <TextField control={control} name="contactPhone" label="Their number" type="tel" />
          <TextField
            control={control}
            name="evidenceRef"
            label="Where can we see your papers?"
            description="A link to your GST certificate and dealership agreement, for example in Google Drive. Only the people who check dealers see it."
            className="sm:col-span-2"
          />
          <div className="sm:col-span-2">
            <Button type="submit" disabled={apply.isPending}>
              {apply.isPending ? "Sending…" : "Send application"}
            </Button>
          </div>
        </form>
      </Form>
    </SectionCard>
  );
}
