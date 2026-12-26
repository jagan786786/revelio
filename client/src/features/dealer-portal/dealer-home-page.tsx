"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { dealerWorkspaceQuery } from "@/services/fairquote";
import { ApplyForm } from "./components/apply-form";
import { BranchReportCard } from "./components/branch-report-card";
import { DealerPage } from "./components/dealer-page";
import { DealershipCard } from "./components/dealership-card";
import { JoinBranch } from "./components/join-branch";

/** /dealer: apply, see how it stands, join a branch; for someone who works at one, its numbers. */
export function DealerHomePage() {
  return (
    <DealerPage
      title="For dealers"
      description="Answer buyers’ requests for a price, keep your stock up to date and take test drives."
      withoutWorkplace={<Dealership />}
    >
      {(workplace) => (
        <>
          {workplace.role !== "agent" && <BranchReportCard branchId={workplace.branchId} />}
          <Dealership />
        </>
      )}
    </DealerPage>
  );
}

function Dealership() {
  const { sessionId } = useAuth();
  const { data } = useQuery({ ...dealerWorkspaceQuery(sessionId), enabled: Boolean(sessionId) });
  if (!data) return <CardSkeleton label="Loading…" rows={3} />;
  const { dealership, workplaces } = data;
  const mayApply = !dealership || dealership.status === "rejected";
  return (
    <div className="space-y-6">
      {dealership && <DealershipCard dealership={dealership} />}
      <JoinBranch />
      {mayApply && workplaces.length === 0 && <ApplyForm />}
    </div>
  );
}
