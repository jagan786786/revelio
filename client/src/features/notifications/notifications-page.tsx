"use client";

import { BellOff, CheckCheck, RefreshCw } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useNotifications } from "./hooks/use-notifications";
import { inAppPath } from "./lib/safe-link";

const when = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

/** The buyer's notifications: enquiry updates and new quotes near the cars they priced. */
export function NotificationsPage() {
  const { live, notifications, unread, loading, failed, retry, markRead } = useNotifications();

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Updates on your enquiries, and new showroom quotes near the cars you’ve priced."
        actions={
          unread > 0 ? (
            <Button variant="outline" size="sm" onClick={() => markRead()}>
              <CheckCheck /> Mark all read
            </Button>
          ) : undefined
        }
      />
      <SectionCard title="Latest" bodyClassName="p-0 sm:p-0">
        {!live && (
          <p className="p-6 text-sm text-muted-foreground">
            This app is running on demo data, so there are no notifications.
          </p>
        )}
        {live && loading && <p className="p-6 text-sm text-muted-foreground">Loading…</p>}
        {live && failed && (
          <EmptyState
            icon={RefreshCw}
            title="Your notifications didn’t load"
            description="Please try again."
            action={<Button onClick={retry}>Try again</Button>}
          />
        )}
        {live && !loading && !failed && notifications.length === 0 && (
          <EmptyState
            icon={BellOff}
            title="Nothing yet"
            description="We’ll tell you here when a showroom answers or quotes near you."
          />
        )}
        {notifications.length > 0 && (
          <ul className="divide-y">
            {notifications.map((n) => {
              const href = inAppPath(n.link);
              const unreadItem = n.readAt === null;
              return (
                <li
                  key={n.id}
                  className={cn(
                    "flex items-start gap-3 px-5 py-4 sm:px-6",
                    unreadItem && "bg-accent/40",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "mt-2 size-2 shrink-0 rounded-full",
                      unreadItem ? "bg-primary" : "bg-transparent",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      {n.title}
                      {unreadItem && <span className="sr-only"> (unread)</span>}
                    </p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {when.format(new Date(n.createdAt))}
                    </p>
                  </div>
                  {href && (
                    <Button asChild variant="outline" size="sm">
                      <Link href={href} onClick={() => unreadItem && markRead([n.id])}>
                        Open
                      </Link>
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>
    </>
  );
}
