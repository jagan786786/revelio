"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { useAdminMutation } from "@/features/admin-shell";
import {
  adminKeys,
  adminTools,
  teamQuery,
  type StaffRole,
  type TeamMember,
} from "@/services/fairquote";

/** The team, adding someone by email, and changing or taking away a role. */
export function useTeam() {
  const { userId } = useAuth();
  const team = useQuery(teamQuery());
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>("editor");
  const changes = [adminKeys.team];

  const add = useAdminMutation(() => adminTools().addTeamMember(email.trim(), role), {
    success: (member) => `${member.name} can use the admin tools within a minute`,
    changes,
    onSuccess: () => setEmail(""),
  });
  const change = useAdminMutation(
    ({ id, to }: { id: string; to: TeamMember["role"] }) => adminTools().changeRole(id, to),
    {
      success: (member) =>
        member.role === "user"
          ? `${member.name} loses access within a minute`
          : `${member.name}’s role changes within a minute`,
      changes,
    },
  );

  return {
    members: team.data ?? [],
    loading: team.isPending,
    failed: team.isError,
    isMe: (member: TeamMember) => member.userId === userId,
    email,
    setEmail,
    role,
    setRole,
    add: () => add.mutate(undefined),
    adding: add.isPending,
    changeRole: (id: string, to: TeamMember["role"]) => change.mutate({ id, to }),
    changing: change.isPending,
  };
}
