"use client";

import {
  Bell,
  CarFront,
  ChevronDown,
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
import { PageSkeleton } from "@/components/shared/page-skeleton";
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
    return <PageSkeleton title="Settings" />;
  }

  return (
    <>
      <PageHeader
        title="Settings"
        description="Your profile, sign-in and security, buying preferences and data."
      />
      <div className="space-y-6">
        <AccountCard account={account} />
        <div className="grid items-start gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-8 [&>*]:min-w-0">
          {/* Six names don't fit beside each other on a phone, so there they are a list to pick from. */}
          <div className="relative lg:hidden">
            <select
              aria-label="Settings section"
              value={tab}
              onChange={(event) => void setTab(event.target.value as TabId)}
              className="h-12 w-full cursor-pointer appearance-none rounded-xl border bg-card pl-4 pr-11 text-base font-semibold shadow-sm"
            >
              {tabs.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2"
              aria-hidden
            />
          </div>
          <nav
            aria-label="Settings sections"
            className="hidden rounded-xl border bg-card p-2 shadow-sm lg:sticky lg:top-24 lg:block"
          >
            <ul role="tablist" aria-orientation="vertical" className="space-y-0.5">
              {tabs.map(({ id, label, icon: Icon }) => {
                const selected = tab === id;
                return (
                  <li key={id} role="presentation">
                    <button
                      type="button"
                      role="tab"
                      id={`tab-${id}`}
                      aria-selected={selected}
                      aria-controls={`panel-${id}`}
                      onClick={() => setTab(id)}
                      className={cn(
                        "flex h-10 w-full items-center cursor-pointer gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-offset-[-2px]",
                        selected ? "bg-accent font-semibold text-primary" : "hover:bg-muted",
                      )}
                    >
                      <Icon className="size-[18px] shrink-0 opacity-75" aria-hidden />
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
            {tab === "notifications" && <NotificationsSection />}
            {tab === "privacy" && <PrivacyPanel account={account} />}
          </div>
        </div>
      </div>
    </>
  );
}

function NotificationsSection() {
  const { settings, failed, retry, save } = useNotificationSettings();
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
  return <NotificationsPanel notifications={settings} onSave={save} />;
}
