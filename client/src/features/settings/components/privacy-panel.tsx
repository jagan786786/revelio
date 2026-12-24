"use client";

import { Download, History, ShieldCheck, Trash2, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { LegalLinks } from "@/components/shared/legal-links";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { business } from "@/config/business";
import type { Account } from "@/features/account";
import { usePrivacyActions } from "../hooks/use-privacy-actions";

function Row({
  icon: Icon,
  title,
  detail,
  action,
}: {
  icon: typeof Download;
  title: string;
  detail: string;
  action: React.ReactNode;
}) {
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div className="flex min-w-0 items-start gap-3">
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{detail}</p>
        </div>
      </div>
      <div className="shrink-0">{action}</div>
    </li>
  );
}

export function PrivacyPanel({ account }: { account: Account }) {
  const { historyCount, busy, canClose, download, clearHistory, deleteAccount } =
    usePrivacyActions(account);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <SectionCard
      id="privacy"
      icon={ShieldCheck}
      tone="success"
      title="Privacy and data"
      description="Your account is held by Clerk. Your price checks and enquiries are kept for your account only. A showroom gets your name and number only when you contact it and agree to share them."
      bodyClassName="p-0 sm:p-0"
    >
      {business && (
        <p className="border-b px-5 py-3 text-sm sm:px-6">
          <LegalLinks />
        </p>
      )}
      <ul className="divide-y">
        <Row
          icon={Download}
          title="Download your data"
          detail="Everything we hold about you (profile, enquiries, price checks, notifications) as a JSON file."
          action={
            <Button
              variant="outline"
              size="sm"
              disabled={busy !== null}
              onClick={() => void download()}
            >
              <Download />
              Download
            </Button>
          }
        />
        <Row
          icon={History}
          title="Clear price history"
          detail={`${String(historyCount)} saved ${historyCount === 1 ? "check" : "checks"}.`}
          action={
            <Button
              variant="outline"
              size="sm"
              disabled={historyCount === 0}
              onClick={() => void clearHistory()}
            >
              <History />
              Clear history
            </Button>
          }
        />
      </ul>
      <div className="border-t border-danger/20 bg-danger-soft/50 px-5 py-4 sm:px-6">
        {!canClose ? (
          <p className="text-sm text-muted-foreground">
            Closing your account needs the FairQuote API; this app is running on demo data.
          </p>
        ) : confirmingDelete ? (
          <div role="alert" className="space-y-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-danger">
              <TriangleAlert className="size-4" aria-hidden />
              Delete your account? You won’t be able to sign in again, and your name, number and
              messages are removed from your enquiries.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="destructive"
                size="sm"
                disabled={busy !== null}
                onClick={() => void deleteAccount()}
              >
                Yes, delete everything
              </Button>
              <Button variant="outline" size="sm" onClick={() => setConfirmingDelete(false)}>
                Keep my account
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-danger">Delete account</p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Locks your sign-in, removes your name, number and messages, and hides your price
                checks and notifications. This can’t be undone from the app.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="border-danger/40 text-danger hover:bg-danger-soft hover:text-danger"
              onClick={() => setConfirmingDelete(true)}
            >
              <Trash2 />
              Delete account
            </Button>
          </div>
        )}
      </div>
    </SectionCard>
  );
}
