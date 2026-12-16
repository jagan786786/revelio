"use client";

import type { ReactNode } from "react";

import { SectionCard } from "@/components/shared/section-card";
import { useAccount } from "@/features/account";

/**
 * Shows admin tools only to admins. This is for the UI only: the API checks the role on
 * every admin request, so hiding a form is never the security boundary.
 */
export function AdminGate({ children }: { children: ReactNode }) {
  const { isLoaded, account } = useAccount();
  if (!isLoaded) return null;
  if (!account?.isAdmin) {
    return (
      <SectionCard title="Admins only">
        <p className="text-sm text-muted-foreground">
          Publishing prices needs an admin account. Ask an admin if you need access.
        </p>
      </SectionCard>
    );
  }
  return <>{children}</>;
}
