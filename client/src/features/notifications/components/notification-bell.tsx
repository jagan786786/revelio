"use client";

import { Bell } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { RequirePermission } from "@/features/account";
import { useNotifications } from "../hooks/use-notifications";

function BellLink() {
  const { live, unread } = useNotifications();
  if (!live) return null;
  const label = unread > 0 ? `Notifications, ${String(unread)} unread` : "Notifications";
  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link href={routes.notifications} aria-label={label}>
        <Bell aria-hidden />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-white"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Link>
    </Button>
  );
}

/** Top-bar bell with the unread count, for buyers who can have notifications. */
export function NotificationBell() {
  return (
    <RequirePermission permission="notifications:own">
      <BellLink />
    </RequirePermission>
  );
}
