"use client";

import { UnusualAmountNotice } from "@/components/shared/unusual-amount-notice";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePublishPriceForm } from "../hooks/use-publish-price-form";

/** The publish form (view). Logic lives in usePublishPriceForm. */
export function PublishPriceForm() {
  const { form, variants, live, publishing, onSubmit, unusual, publishAnyway } =
    usePublishPriceForm();

  return (
    <SectionCard
      title="New ex-showroom price"
      description="The new price starts on its date; the current one ends the day before."
    >
      <Form {...form}>
        <form
          onSubmit={(event) => void onSubmit(event)}
          className="grid gap-5 sm:grid-cols-2"
          noValidate
        >
          <FormField
            control={form.control}
            name="variantId"
            render={({ field }) => (
              <FormItem className="sm:col-span-2">
                <FormLabel>Car and variant</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {variants.map((car) => (
                      <SelectItem key={car.id} value={car.id}>
                        {car.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="stateCode"
            render={({ field }) => (
              <FormItem>
                <FormLabel>State code</FormLabel>
                <FormControl>
                  <Input {...field} maxLength={2} autoCapitalize="characters" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="amountRupees"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Ex-showroom price (₹)</FormLabel>
                <FormControl>
                  <Input {...field} inputMode="numeric" placeholder="1849000" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="effectiveFrom"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Starts on</FormLabel>
                <FormControl>
                  <Input {...field} type="date" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="source"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Source</FormLabel>
                <FormControl>
                  <Input {...field} placeholder="Mahindra price list, Jan 2027" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="sourceUrl"
            render={({ field }) => (
              <FormItem className="sm:col-span-2">
                <FormLabel>Source link (optional)</FormLabel>
                <FormControl>
                  <Input {...field} type="url" placeholder="https://" />
                </FormControl>
                <FormDescription>https links only.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="space-y-4 sm:col-span-2">
            <UnusualAmountNotice message={unusual} pending={publishing} onConfirm={publishAnyway} />
            <Button type="submit" size="lg" disabled={publishing || !live}>
              {publishing ? "Publishing…" : "Publish price"}
            </Button>
            {!live && (
              <p className="mt-2 text-sm text-muted-foreground">
                Connect the FairQuote API (NEXT_PUBLIC_FAIRQUOTE_API_URL) to publish prices.
              </p>
            )}
          </div>
        </form>
      </Form>
    </SectionCard>
  );
}
