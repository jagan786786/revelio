"use client";

import { Bell } from "lucide-react";
import { toast } from "sonner";

import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import type { NotificationPreferences } from "@/features/account/lib/preferences";

const options: { key: keyof NotificationPreferences; title: string; detail: string }[] = [
  {
    key: "priceDrops",
    title: "Price drops",
    detail: "When a showroom near you lowers the on-road price of your car.",
  },
  {
    key: "weeklyDigest",
    title: "Weekly summary",
    detail: "A short email with price changes for the cars you’ve checked.",
  },
  {
    key: "whatsappTips",
    title: "Tips on WhatsApp",
    detail: "Negotiation reminders before your showroom visit.",
  },
];

export function NotificationsPanel({
  notifications,
  onSave,
}: {
  notifications: NotificationPreferences;
  onSave: (notifications: NotificationPreferences) => Promise<void>;
}) {
  const toggle = async (key: keyof NotificationPreferences, value: boolean) => {
    try {
      await onSave({ ...notifications, [key]: value });
      toast.success(value ? "Turned on" : "Turned off");
    } catch {
      toast.error("Couldn’t save. Check your connection and try again.");
    }
  };

  return (
    <SectionCard
      id="notifications"
      icon={Bell}
      title="Notifications"
      description="Choose what we tell you about. Changes save straight away."
      aside={<Badge variant="muted">Coming soon</Badge>}
      bodyClassName="p-0 sm:p-0"
    >
      <ul className="divide-y">
        {options.map((option) => (
          <li
            key={option.key}
            className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6"
          >
            <div className="min-w-0">
              <p id={`notify-${option.key}`} className="text-sm font-semibold">
                {option.title}
              </p>
              <p
                id={`notify-${option.key}-detail`}
                className="mt-0.5 text-sm text-muted-foreground"
              >
                {option.detail}
              </p>
            </div>
            <Switch
              checked={notifications[option.key]}
              onCheckedChange={(value) => void toggle(option.key, value)}
              aria-labelledby={`notify-${option.key}`}
              aria-describedby={`notify-${option.key}-detail`}
            />
          </li>
        ))}
      </ul>
      <p className="border-t bg-muted/30 px-5 py-3 text-xs text-muted-foreground sm:px-6">
        Your choices are saved now. Alerts start sending once live prices are available for your
        area.
      </p>
    </SectionCard>
  );
}
