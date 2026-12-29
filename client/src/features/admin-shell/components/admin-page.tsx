"use client";

import { RefreshCw } from "lucide-react";
import type { ReactNode } from "react";

import { AccessDeniedCard } from "@/components/shared/access-denied-card";
import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { RequirePermission } from "@/features/account";
import type { Permission } from "@/lib/permissions";

/** An admin screen: title, permission check, and the live API it needs. */
export function AdminPage({
  title,
  description,
  permission,
  children,
}: {
  title: string;
  description: string;
  permission: Permission;
  children: ReactNode;
}) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <RequirePermission
        permission={permission}
        loading={<CardSkeleton label="Loading…" />}
        failed={(retry) => (
          <div role="alert">
            <EmptyState
              icon={RefreshCw}
              title="We couldn’t check your access"
              description="The connection may have dropped. Nothing is lost."
              action={<Button onClick={retry}>Try again</Button>}
            />
          </div>
        )}
        fallback={
          <AccessDeniedCard title="No access">
            Your account can’t open this page. Ask an admin if you need it.
          </AccessDeniedCard>
        }
      >
        <div className="space-y-6">{children}</div>
      </RequirePermission>
    </>
  );
}
