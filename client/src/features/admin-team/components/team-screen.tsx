"use client";

import { UserPlus, Users } from "lucide-react";
import { useId, useState } from "react";

import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ListState } from "@/features/admin-shell";
import type { StaffRole, TeamMember } from "@/services/fairquote";
import { useTeam } from "../hooks/use-team";

const ROLES: { value: StaffRole; label: string; can: string }[] = [
  { value: "editor", label: "Editor", can: "prices, quotes, showrooms, cars and areas" },
  { value: "support", label: "Support", can: "the enquiry inbox, with buyers’ contact details" },
  { value: "admin", label: "Admin", can: "everything, including tax rules and this page" },
];

/** Add someone, and see and change who has access. */
export function TeamScreen() {
  const state = useTeam();
  return (
    <>
      <AddMember state={state} />
      <SectionCard icon={Users} title="People" bodyClassName="p-0 sm:p-0">
        <ListState
          loading={state.loading}
          failed={state.failed}
          empty={state.members.length === 0}
          emptyText="Nobody has a role yet."
        />
        <ul className="divide-y">
          {state.members.map((member) => (
            <MemberRow key={member.userId} member={member} state={state} />
          ))}
        </ul>
      </SectionCard>
    </>
  );
}

type TeamState = ReturnType<typeof useTeam>;

function RoleSelect({
  value,
  label,
  disabled,
  onChange,
}: {
  value: StaffRole;
  label: string;
  disabled?: boolean;
  onChange: (role: StaffRole) => void;
}) {
  return (
    <Select value={value} disabled={disabled} onValueChange={(next) => onChange(next as StaffRole)}>
      <SelectTrigger aria-label={label} className="w-32">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ROLES.map((role) => (
          <SelectItem key={role.value} value={role.value}>
            {role.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function AddMember({ state }: { state: TeamState }) {
  const emailId = useId();
  return (
    <SectionCard
      icon={UserPlus}
      title="Add someone"
      description="They need a FairQuote account first: ask them to sign up, then add their email."
    >
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          state.add();
        }}
      >
        <div className="w-full space-y-1.5 sm:w-72">
          <label htmlFor={emailId} className="text-sm font-medium">
            Email
          </label>
          <Input
            id={emailId}
            type="email"
            required
            value={state.email}
            onChange={(event) => state.setEmail(event.target.value)}
          />
        </div>
        <RoleSelect value={state.role} label="Role" onChange={state.setRole} />
        <Button type="submit" disabled={state.adding}>
          {state.adding ? "Adding…" : "Add"}
        </Button>
      </form>
      <dl className="mt-4 space-y-1 text-sm text-muted-foreground">
        {ROLES.map((role) => (
          <div key={role.value}>
            <dt className="inline font-medium text-foreground">{role.label}:</dt>{" "}
            <dd className="inline">{role.can}</dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
}

function MemberRow({ member, state }: { member: TeamMember; state: TeamState }) {
  const [removing, setRemoving] = useState(false);
  const me = state.isMe(member);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6">
      <div className="min-w-0 text-sm">
        <p className="font-semibold">
          {member.name} {me && <Badge variant="muted">You</Badge>}
        </p>
        <p className="truncate text-xs text-muted-foreground">{member.email}</p>
      </div>
      {removing ? (
        <div className="flex items-center gap-2 text-sm">
          Take access away?
          <Button
            size="sm"
            variant="destructive"
            disabled={state.changing}
            onClick={() => state.changeRole(member.userId, "user")}
          >
            Take away
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setRemoving(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <RoleSelect
            value={member.role as StaffRole}
            label={`Role of ${member.name}`}
            disabled={me || state.changing}
            onChange={(role) => state.changeRole(member.userId, role)}
          />
          {!me && (
            <Button size="sm" variant="ghost" onClick={() => setRemoving(true)}>
              Remove
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
