"use client";

import { Flag } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { Button } from "@/components/ui/button";
import { RequirePermission } from "@/features/account";
import { isLiveApi, type ReportSubject } from "@/services/fairquote";

/** With the form libraries, only for those who open it. */
const ReportForm = dynamic(() => import("./report-form"), {
  loading: () => <CardSkeleton label="Loading the form…" />,
});

const reportButton = (open: () => void) => (
  <Button variant="ghost" size="sm" className="-ml-3" onClick={open}>
    <Flag /> Is one of our amounts wrong?
  </Button>
);

/** "Is an amount wrong?": reports one of the amounts on the page it is on. */
export function ReportPrice({ subject }: { subject: ReportSubject }) {
  const [started, setStarted] = useState(false);
  if (!isLiveApi() || subject.amounts.length === 0) return null;
  return (
    <RequirePermission permission="price-reports:own">
      {started ? (
        <ReportForm subject={subject} closed={reportButton} />
      ) : (
        reportButton(() => setStarted(true))
      )}
    </RequirePermission>
  );
}
