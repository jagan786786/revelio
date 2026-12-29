import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

/** Inside a form: there is nothing to choose, and what one can do instead. */
export function NoneHere({
  href,
  action,
  children,
}: {
  href: string;
  action: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg bg-accent p-4 text-sm">
      <p className="min-w-0 flex-[1_1_18rem]">{children}</p>
      <Button asChild variant="outline" className="font-bold">
        <Link href={href}>{action}</Link>
      </Button>
    </div>
  );
}
