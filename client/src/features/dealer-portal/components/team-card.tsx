"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { SelectField, TextField } from "@/components/shared/form-fields";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { formatMoment } from "@/lib/dates";
import { branchTeamQuery, dealers, type Workplace } from "@/services/fairquote";
import { useDealerMutation } from "../hooks/use-dealer-mutation";
import { roleLabel } from "../lib/labels";
import { invitationSchema, type InvitationValues } from "../lib/schema";
import { ListState } from "./list-state";

export function TeamCard({ workplace }: { workplace: Workplace }) {
  const { sessionId } = useAuth();
  const { branchId, role } = workplace;
  const team = useQuery({ ...branchTeamQuery(sessionId, branchId), enabled: Boolean(sessionId) });
  const [leaving, setLeaving] = useState<string | null>(null);
  const remove = useDealerMutation(
    (id: string) => dealers().removeFromBranch(branchId, id),
    "They can’t open this branch any more",
    () => setLeaving(null),
  );
  const withdraw = useDealerMutation(
    (id: string) => dealers().withdrawInvitation(branchId, id),
    "The code doesn’t work any more",
  );
  const owner = role === "owner";
  const { members = [], invitations = [] } = team.data ?? {};
  return (
    <>
      <SectionCard icon={Users} title="Who works here" bodyClassName="p-0 sm:p-0">
        <ListState
          loading={team.isPending}
          error={team.data ? null : team.error}
          empty={false}
          emptyText=""
        />
        <ul className="divide-y text-sm">
          {members.map((member) => (
            <li
              key={member.membershipId}
              className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6"
            >
              <span>
                <strong>{member.name ?? "Someone"}</strong> {member.you && "(you)"}
                <span className="block text-muted-foreground">{roleLabel[member.role]}</span>
              </span>
              {owner &&
                member.role !== "owner" &&
                (leaving === member.membershipId ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(member.membershipId)}
                  >
                    Yes, take them off
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Take ${member.name ?? "them"} off the branch`}
                    onClick={() => setLeaving(member.membershipId)}
                  >
                    Take off
                  </Button>
                ))}
            </li>
          ))}
          {invitations.map((invitation) => (
            <li
              key={invitation.id}
              className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6"
            >
              <span>
                <strong>{invitation.name}</strong>
                <span className="block text-muted-foreground">
                  Invited as {roleLabel[invitation.role].toLowerCase()}, until{" "}
                  {formatMoment(invitation.expiresAt)}
                </span>
              </span>
              {owner && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Withdraw the invitation of ${invitation.name ?? "this person"}`}
                  onClick={() => withdraw.mutate(invitation.id)}
                >
                  Withdraw
                </Button>
              )}
            </li>
          ))}
        </ul>
      </SectionCard>
      {owner && <Invite branchId={branchId} />}
    </>
  );
}

function Invite({ branchId }: { branchId: string }) {
  const [made, setMade] = useState<{ name: string; code: string } | null>(null);
  const form = useForm<InvitationValues>({
    resolver: zodResolver(invitationSchema),
    defaultValues: { name: "", role: "agent" },
  });
  const invite = useDealerMutation(
    (values: InvitationValues) => dealers().inviteToBranch(branchId, values),
    null,
    ({ code }, { name }) => {
      setMade({ name, code });
      form.reset();
    },
  );
  return (
    <SectionCard
      icon={UserPlus}
      title="Invite someone"
      description="They sign in to FairQuote with their own account and enter the code under For dealers."
    >
      <Form {...form}>
        <form
          aria-label="Invite someone"
          className="grid items-end gap-4 sm:grid-cols-[1fr_12rem_auto]"
          onSubmit={(event) => void form.handleSubmit((values) => invite.mutate(values))(event)}
          noValidate
        >
          <TextField control={form.control} name="name" label="Name" />
          <SelectField
            control={form.control}
            name="role"
            label="Works as"
            options={[
              { value: "agent", label: roleLabel.agent },
              { value: "manager", label: roleLabel.manager },
            ]}
          />
          <Button type="submit" disabled={invite.isPending}>
            Make a code
          </Button>
        </form>
      </Form>
      {made && (
        <div role="status" className="mt-4 rounded-lg border bg-muted/40 p-4 text-sm">
          <p>Give this code to {made.name}. It works once, for 7 days. We can’t show it again.</p>
          <p className="mt-2 select-all break-all font-mono text-base font-bold">{made.code}</p>
        </div>
      )}
    </SectionCard>
  );
}
