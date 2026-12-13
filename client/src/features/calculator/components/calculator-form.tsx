"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Banknote, Building2, Landmark, Loader2, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { useSession } from "@/providers/session-store";
import { cars, defaultFairPriceInput, isLiveApi, listVariants } from "@/services/fairquote";
import { calculatorSchema, type CalculatorValues } from "../schema";

type CalculatorFormProps = {
  onCalculate: (values: CalculatorValues) => Promise<void>;
};

export function CalculatorForm({ onCalculate }: CalculatorFormProps) {
  const form = useForm<CalculatorValues>({
    resolver: zodResolver(calculatorSchema),
    defaultValues: defaultFairPriceInput,
  });
  const submitting = form.formState.isSubmitting;
  // Start from the buyer's saved preferences (Settings → Buying preferences).
  const session = useSession();
  const buying = session.status === "signed-in" ? session.buying : null;
  useEffect(() => {
    if (!buying || form.formState.isDirty) return;
    form.reset({
      ...form.getValues(),
      pincode: buying.pincode,
      ownerType: buying.ownerType,
      payment: buying.payment,
    });
  }, [buying, form]);
  // The demo cars render first; with the API live, its catalogue replaces them.
  const [variants, setVariants] = useState(cars);
  useEffect(() => {
    if (!isLiveApi()) return;
    let active = true;
    listVariants()
      .then((list) => active && list.length > 0 && setVariants(list))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return (
    <Card>
      <CardContent className="p-5 sm:p-6">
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
      </CardContent>
    </Card>
  );
}
