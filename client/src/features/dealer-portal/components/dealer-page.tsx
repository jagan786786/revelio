"use client";

import { Briefcase } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { AccessDeniedCard } from "@/components/shared/access-denied-card";
import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { NeedsLiveApi } from "@/components/shared/needs-live-api";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { routes } from "@/config/navigation";
import { RequirePermission } from "@/features/account";
import { cn } from "@/lib/utils";
import { isLiveApi, type DealerRole, type Workplace } from "@/services/fairquote";
import { useWorkplace } from "../hooks/use-workplace";
import { roleLabel } from "../lib/labels";

const SECTIONS: { href: string; label: string; roles: readonly DealerRole[] }[] = [
  { href: routes.dealer, label: "Overview", roles: ["owner", "manager", "agent"] },
  { href: routes.dealerRequests, label: "Price requests", roles: ["owner", "manager", "agent"] },
  { href: routes.dealerLeads, label: "Enquiries", roles: ["owner", "manager", "agent"] },
  { href: routes.dealerAppointments, label: "Test drives", roles: ["owner", "manager", "agent"] },
  { href: routes.dealerInventory, label: "Stock", roles: ["owner", "manager"] },
  { href: routes.dealerTeam, label: "Team", roles: ["owner", "manager"] },
];

type DealerPageProps = {
  title: string;
  description: string;
  /** Who it is for at the branch; the API decides again. */
  roles?: readonly DealerRole[];
  /** In place of "you don't work anywhere". */
  withoutWorkplace?: ReactNode;
  children: (workplace: Workplace) => ReactNode;
};

/** A page about one branch: which one, its sections, and whether this person may be here. */
export function DealerPage(props: DealerPageProps) {
  return (
    <>
      <PageHeader title={props.title} description={props.description} />
      {isLiveApi() ? (
        <RequirePermission permission="dealer:work" loading={<CardSkeleton label="Loading…" />}>
          <AtWork {...props} />
        </RequirePermission>
      ) : (
        <NeedsLiveApi what="The dealer pages" />
      )}
    </>
  );
}

function AtWork({ roles, withoutWorkplace, children }: DealerPageProps) {
  const { workspace, workplaces, workplace, setBranch } = useWorkplace();
  const pathname = usePathname();
  if (workspace.isPending) return <CardSkeleton label="Loading…" rows={4} />;
  if (workspace.isError && !workspace.data) {
    return (
      <EmptyState
        icon={Briefcase}
        title="This didn’t load"
        description={workspace.error.message}
        action={<Button onClick={() => void workspace.refetch()}>Try again</Button>}
      />
    );
  }
  if (!workplace) {
    return (
      withoutWorkplace ?? (
        <EmptyState
          icon={Briefcase}
          title="You don’t work at this branch"
          description="You were taken off it, or it isn’t on FairQuote now."
          action={
            <Button asChild>
              <Link href={routes.dealer}>For dealers</Link>
            </Button>
          }
        />
      )
    );
  }
  const sections = SECTIONS.filter((section) => section.roles.includes(workplace.role));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        {workplaces.length > 1 ? (
          <Select value={workplace.branchId} onValueChange={setBranch}>
            <SelectTrigger aria-label="Branch" className="w-full sm:w-72">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {workplaces.map((one) => (
                <SelectItem key={one.branchId} value={one.branchId}>
                  {one.showroomName}, {one.area}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p className="font-bold">
            {workplace.showroomName}, {workplace.area}
          </p>
        )}
        <span className="text-sm text-muted-foreground">{roleLabel[workplace.role]}</span>
      </div>
      <nav aria-label="Dealer" className="flex gap-1 overflow-x-auto border-b">
        {sections.map(({ href, label }) => (
          <Link
            key={href}
            href={`${href}?branch=${workplace.branchId}`}
            aria-current={pathname === href ? "page" : undefined}
            className={cn(
              "whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium",
              pathname === href
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
      {!roles || roles.includes(workplace.role) ? (
        <div key={workplace.branchId} className="space-y-6">
          {children(workplace)}
        </div>
      ) : (
        <AccessDeniedCard title="For managers">
          Ask a manager of this branch if you need something here.
        </AccessDeniedCard>
      )}
    </div>
  );
}
