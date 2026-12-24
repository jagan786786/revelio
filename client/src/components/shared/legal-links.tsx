import Link from "next/link";

import { business } from "@/config/business";
import { routes } from "@/config/navigation";

/** "Privacy policy · Terms of use", once there is a business to name in them. */
export function LegalLinks({ className }: { className?: string }) {
  if (!business) return null;
  return (
    <span className={className}>
      <Link href={routes.privacy} className="font-medium text-primary hover:underline">
        Privacy policy
      </Link>
      {" · "}
      <Link href={routes.terms} className="font-medium text-primary hover:underline">
        Terms of use
      </Link>
    </span>
  );
}
