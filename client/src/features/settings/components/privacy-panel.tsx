"use client";

import { Download, History, ShieldCheck, Trash2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { useSignOut } from "@/hooks/use-sign-out";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import type { SignedInSession } from "@/providers/session-store";
import { useWorkspace, workspaceActions } from "@/providers/workspace-store";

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

export function PrivacyPanel({ session }: { session: SignedInSession }) {
  const workspace = useWorkspace();
  const { quoteCheck } = useQuoteCheck();
  const signOut = useSignOut();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const download = () => {
    const data = { exportedAt: new Date().toISOString(), account: session, workspace, quoteCheck };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const link = Object.assign(document.createElement("a"), {
      href: url,
      download: "fairquote-data.json",
    });
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <SectionCard
      id="privacy"
      icon={ShieldCheck}
      tone="success"
      title="Privacy and data"
      description="Your checks stay on this device. Nothing is sent to dealers."
      bodyClassName="p-0 sm:p-0"
    >
      <ul className="divide-y">
        <Row
          icon={Download}
          title="Download your data"
          detail="Your profile, preferences and price checks as a JSON file."
          action={
            <Button variant="outline" size="sm" onClick={download}>
              <Download />
              Download
            </Button>
          }
        />
        <Row
          icon={History}
          title="Clear price history"
          detail={`${String(workspace.history.length)} saved ${workspace.history.length === 1 ? "check" : "checks"} on this device.`}
          action={
            <Button
              variant="outline"
              size="sm"
              disabled={workspace.history.length === 0}
              onClick={() => {
                workspaceActions.clear();
                toast.success("Price history cleared");
              }}
            >
              <History />
              Clear history
            </Button>
          }
        />
      </ul>
      <div className="border-t border-danger/20 bg-danger-soft/50 px-5 py-4 sm:px-6">
        {confirmingDelete ? (
          <div role="alert" className="space-y-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-danger">
              <TriangleAlert className="size-4" aria-hidden />
              Delete your account and everything saved on this device?
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" size="sm" onClick={signOut}>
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
                Removes your profile, preferences and checks. This can’t be undone.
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
