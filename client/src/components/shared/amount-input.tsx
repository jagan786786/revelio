import { useState, type ComponentProps } from "react";

import { Input } from "@/components/ui/input";

const toAmount = (text: string) => Math.max(Number(text) || 0, 0);

type AmountInputProps = Omit<ComponentProps<typeof Input>, "value" | "onChange"> & {
  amount: number;
  onAmountChange: (amount: number) => void;
  /** Nothing in the box until something is typed, instead of a 0. */
  startEmpty?: boolean;
};

/**
 * Rupees, as typed. An emptied box counts as ₹0 but stays empty, so the next digit starts a new
 * number instead of following a 0 that nobody typed.
 */
export function AmountInput({
  amount,
  onAmountChange,
  startEmpty = false,
  ...props
}: AmountInputProps) {
  const [text, setText] = useState(startEmpty && amount === 0 ? "" : String(amount));
  return (
    <Input
      {...props}
      type="number"
      inputMode="numeric"
      min={0}
      // The amount can also change from outside (another car): then what was typed is out of date.
      value={toAmount(text) === amount ? text : String(amount)}
      onChange={(event) => {
        setText(event.target.value);
        onAmountChange(toAmount(event.target.value));
      }}
    />
  );
}
