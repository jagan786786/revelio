"use client";

import {
  ArrowRight,
  Banknote,
  Building2,
  CarFront,
  Landmark,
  Loader2,
  UserRound,
} from "lucide-react";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl } from "@/components/shared/segmented-control";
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
import { siteConfig } from "@/config/site";
import { type CalculatorValues } from "../lib/schema";
import { useCalculatorForm } from "../hooks/use-calculator-form";

type CalculatorFormProps = {
  onCalculate: (values: CalculatorValues) => Promise<void>;
};

export function CalculatorForm({ onCalculate }: CalculatorFormProps) {
  const { form, submitting, variants } = useCalculatorForm();
  return (
    <SectionCard
      id="your-car"
      icon={CarFront}
      title="Your car"
      description="Pick the car and where you’ll buy it."
      bodyClassName="py-5"
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onCalculate)} className="space-y-5" noValidate>
          <FormField
            control={form.control}
            name="variantId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Car and variant</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger className="h-11">
                      <SelectValue placeholder="Choose a variant" />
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
            name="pincode"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Showroom pincode</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    className="h-11"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={6}
                    placeholder="e.g. 500084"
                    onChange={(event) => field.onChange(event.target.value.replace(/\D/g, ""))}
                  />
                </FormControl>
                <FormDescription>
                  {siteConfig.region} · {siteConfig.state}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="ownerType"
            render={({ field }) => (
              <SegmentedControl
                label="Buying as"
                value={field.value}
                onValueChange={field.onChange}
                options={[
                  { value: "individual", label: "Individual", icon: UserRound },
                  { value: "company", label: "Company", icon: Building2 },
                ]}
              />
            )}
          />
          <FormField
            control={form.control}
            name="payment"
            render={({ field }) => (
              <SegmentedControl
                label="Payment"
                value={field.value}
                onValueChange={field.onChange}
                options={[
                  { value: "cash", label: "Cash", icon: Banknote },
                  { value: "loan", label: "Loan", icon: Landmark },
                ]}
              />
            )}
          />
          <Button type="submit" size="lg" className="h-11 w-full" disabled={submitting}>
            {submitting ? <Loader2 className="animate-spin" /> : null}
            {submitting ? "Calculating…" : "Calculate fair price"}
            {!submitting && <ArrowRight />}
          </Button>
        </form>
      </Form>
    </SectionCard>
  );
}
