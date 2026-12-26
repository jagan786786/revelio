"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";

import { FilterSelect } from "@/components/shared/filter-select";
import { branchTeamQuery, type Assignee, type Workplace } from "@/services/fairquote";
import { useDealerMutation } from "../hooks/use-dealer-mutation";
import { roleLabel } from "../lib/labels";

/** Who handles it. A manager chooses; an agent sees only what is theirs anyway. */
export function AssigneeSelect({
  workplace,
  assignedTo,
  what,
  assign,
}: {
  workplace: Workplace;
  assignedTo: Assignee;
  /** For screen readers: "Who handles Asha’s enquiry". */
  what: string;
  assign: (membershipId: string | null) => Promise<void>;
}) {
  const { sessionId } = useAuth();
  const manages = workplace.role !== "agent";
  const team = useQuery({
    ...branchTeamQuery(sessionId, workplace.branchId),
    enabled: manages && Boolean(sessionId),
  });
  const save = useDealerMutation(assign, "Saved");
  if (!manages) return null;
  return (
    <FilterSelect
      label={what}
      allLabel="Handled by nobody yet"
      value={assignedTo?.membershipId ?? null}
      onChange={(id) => save.mutate(id)}
      options={(team.data?.members ?? []).map((member) => ({
        value: member.membershipId,
        label: `${member.name ?? "Someone"} (${roleLabel[member.role]})`,
      }))}
    />
  );
}
