"use client";

import {
  Bell,
  CarFront,
  Inbox,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useQueryState, parseAsStringLiteral } from "nuqs";

import { useAccount, type NotificationPreferences } from "@/features/account";
import { useNotificationSettings } from "@/features/notifications";
import { MyEnquiries } from "@/features/enquiries";
import { AccountCard } from "./components/account-card";
import { BuyingForm } from "./components/buying-form";
import { NotificationsPanel } from "./components/notifications-panel";
import { PrivacyPanel } from "./components/privacy-panel";
import { ProfileForm } from "./components/profile-form";
import { SecurityPanel } from "./components/security-panel";

type TabId = "profile" | "security" | "buying" | "enquiries" | "notifications" | "privacy";

const tabs: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "security", label: "Sign-in and security", icon: KeyRound },
  { id: "buying", label: "Buying preferences", icon: CarFront },
  { id: "enquiries", label: "My enquiries", icon: Inbox },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "privacy", label: "Privacy and data", icon: ShieldCheck },
];

export function SettingsPage() {
  const { isLoaded, account, savePreferences, saveName } = useAccount();
  // In the URL (?tab=enquiries), so notifications and links can open a section directly.
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(tabs.map((t) => t.id)).withDefault("profile"),
  );

  // proxy.ts only lets signed-in buyers reach this page; this covers Clerk still loading.
  if (!isLoaded || !account) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center" role="status">
        <Loader2 className="size-6 animate-spin text-primary" aria-label="Loading your account" />
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Settings"
        description="Your profile, sign-in and security, buying preferences and data."
      />
      <div className="space-y-6">
        <AccountCard account={account} />
        <div className="grid items-start gap-6 lg:grid-cols-[14rem_1fr] [&>*]:min-w-0">
          <nav
            aria-label="Settings sections"
            className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] lg:sticky lg:top-24 lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden"
          >
            <ul role="tablist" aria-orientation="vertical" className="flex gap-1 lg:flex-col">
              {tabs.map(({ id, label, icon: Icon }) => {
                const selected = tab === id;
                return (
                  <li key={id} role="presentation" className="shrink-0">
                    <button
                      type="button"
                      role="tab"
                      id={`tab-${id}`}
                      aria-selected={selected}
                      aria-controls={`panel-${id}`}
                      onClick={() => setTab(id)}
                      className={cn(
                        "flex h-10 w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors duration-200",
                        selected
                          ? "bg-card text-primary shadow-sm ring-1 ring-border"
                          : "text-muted-foreground hover:bg-card/70 hover:text-foreground",
                      )}
                    >
                      <Icon className="size-4" aria-hidden />
                      {label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div
            role="tabpanel"
            id={`panel-${tab}`}
            aria-labelledby={`tab-${tab}`}
            key={tab}
            className="duration-200 animate-in fade-in motion-reduce:animate-none"
          >
            {/* Keyed by the saved values so a form resets to them after saving. */}
            {tab === "profile" && (
              <ProfileForm
                key={`${account.firstName}|${account.lastName}`}
                account={account}
                onSave={saveName}
                onManageEmail={() => setTab("security")}
              />
            )}
            {tab === "security" && <SecurityPanel />}
            {tab === "buying" && (
              <BuyingForm
                key={JSON.stringify(account.preferences.buying)}
                buying={account.preferences.buying}
                onSave={(buying) => savePreferences({ buying })}
              />
            )}
            {tab === "enquiries" && <MyEnquiries />}
            {tab === "notifications" && (
              <NotificationsSection
                demo={account.preferences.notifications}
                saveDemo={(notifications) => savePreferences({ notifications })}
              />
            )}
            {tab === "privacy" && <PrivacyPanel account={account} />}
          </div>
        </div>
      </div>
    </>
  );
}

/** Notification settings from the server (live) or Clerk preferences (demo). */
function NotificationsSection({
  demo,
  saveDemo,
}: {
  demo: NotificationPreferences;
  saveDemo: (notifications: NotificationPreferences) => Promise<void>;
}) {
  const { live, settings, failed, retry, save } = useNotificationSettings({
    settings: { ...demo, enquiryUpdates: true },
    save: ({ enquiryUpdates: _always, ...rest }) => saveDemo(rest),
  });
  if (failed) {
    return (
      <EmptyState
        icon={RefreshCw}
        title="Your notification settings didn’t load"
        description="Check your connection and try again."
        action={<Button onClick={retry}>Try again</Button>}
      />
    );
  }
  if (!settings) {
    return (
      <div className="flex min-h-24 items-center justify-center" role="status">
        <Loader2 className="size-5 animate-spin text-primary" aria-label="Loading your settings" />
      </div>
    );
  }
  return <NotificationsPanel notifications={settings} onSave={save} live={live} />;
}
