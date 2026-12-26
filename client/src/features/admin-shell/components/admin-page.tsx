"use client";

import type { ReactNode } from "react";

import { AccessDeniedCard } from "@/components/shared/access-denied-card";
import { CardSkeleton } from "@/components/shared/card-skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { RequirePermission } from "@/features/account";
import type { Permission } from "@/lib/permissions";
import { isLiveApi } from "@/services/fairquote";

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
        fallback={
          <AccessDeniedCard title="No access">
            Your account can’t open this page. Ask an admin if you need it.
          </AccessDeniedCard>
        }
      >
        {isLiveApi() ? (
          <div className="space-y-6">{children}</div>
        ) : (
          <AccessDeniedCard title="Needs the FairQuote API">
            Connect the API (NEXT_PUBLIC_FAIRQUOTE_API_URL) to use this page.
          </AccessDeniedCard>
        )}
      </RequirePermission>
    </>
  );
}
