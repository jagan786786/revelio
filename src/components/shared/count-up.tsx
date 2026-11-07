"use client";

import { useCountUp } from "@/hooks/use-count-up";
import { formatRupees } from "@/lib/format";

export function CountUpRupees({ value }: { value: number }) {
  const shown = useCountUp(value);
  return (
    <span className="tabular-nums" aria-label={formatRupees(value)}>
      {formatRupees(shown)}
    </span>
  );
}
