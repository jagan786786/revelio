import { ArrowRight, MessageCircle } from "lucide-react";
import Link from "next/link";

import { routes } from "@/config/navigation";
import type { PriceLine } from "@/services/fairquote";

/** Plain-language reason for a charge, plus a calm line to say at the showroom. */
export function ChargeExplanation({
  line,
}: {
  line: Pick<PriceLine, "explanation" | "whatToSay">;
}) {
  return (
    <div className="space-y-2 rounded-lg bg-muted/70 p-3 text-sm">
      <p>{line.explanation}</p>
      {line.whatToSay && (
        <p className="flex gap-2 text-primary">
          <MessageCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <span className="font-semibold">Try saying: </span>“{line.whatToSay}”
          </span>
        </p>
      )}
      <Link
        href={routes.howWeCalculate}
        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
      >
        How we calculate <ArrowRight className="size-3" aria-hidden />
      </Link>
    </div>
  );
}
