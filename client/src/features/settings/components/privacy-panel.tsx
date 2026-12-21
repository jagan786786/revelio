"use client";

import { Download, History, ShieldCheck, Trash2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { useClerk, useReverification, useUser } from "@clerk/nextjs";

import { authRoutes } from "@/config/clerk";
import { siteConfig } from "@/config/site";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import type { Account } from "@/features/account";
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

export function PrivacyPanel({ account }: { account: Account }) {
  const workspace = useWorkspace();
  const { user } = useUser();
  const { signOut } = useClerk();
  const { quoteCheck, clearQuoteCheck } = useQuoteCheck();
  const [deleting, setDeleting] = useState(false);
  // Deleting needs a recent sign-in: if the session is older than Clerk allows, it asks the
  // buyer to confirm their password (or code) first, then runs the delete.
  const deleteUser = useReverification(() => user?.delete());

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      await deleteUser();
      clearQuoteCheck();
      workspaceActions.clear();
      await signOut({ redirectUrl: siteConfig.websiteUrl ?? authRoutes.signUp });
    } catch {
      setDeleting(false);
      toast.error("Your account wasn’t deleted. Please try again.");
    }
  };
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const download = () => {
    const data = { exportedAt: new Date().toISOString(), account, workspace, quoteCheck };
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
      description="Your account is held by Clerk. Your price checks stay on this device, for your account only, and are wiped when you sign out. A showroom gets your number only when you contact it."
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
              <Button
                variant="destructive"
                size="sm"
                disabled={deleting}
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
                Removes your account, sign-in methods, preferences and checks. This can’t be undone.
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
