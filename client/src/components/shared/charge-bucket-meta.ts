import { Ban, Scale, ShieldCheck, type LucideIcon } from "lucide-react";

import type { Tone } from "@/components/shared/stat-tile";
import type { ChargeBucket } from "@/services/fairquote";

/** Icon, colour and wording for each kind of charge. Used by the calculator and the quote checker. */
export const bucketMeta: Record<
  ChargeBucket,
  { icon: LucideIcon; tone: Tone; description: string; totalLabel: string }
> = {
  fixed: {
    icon: ShieldCheck,
    tone: "success",
    description: "Set by law or the manufacturer. The same at every showroom.",
    totalLabel: "Total",
  },
  range: {
    icon: Scale,
    tone: "warning",
    description: "A market price. Compare the same cover outside the showroom.",
    totalLabel: "Range",
  },
  optional: {
    icon: Ban,
    tone: "danger",
    description: "Dealer extras, not required to register the car. Fair price: ₹0.",
    totalLabel: "Fair",
  },
};
