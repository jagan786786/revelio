"use client";

import { useAuth } from "@clerk/nextjs";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { useId, useState } from "react";

import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  dealers,
  linkableShowroomsQuery,
  type Dealership,
  type LinkableShowroom,
} from "@/services/fairquote";
import { useDealerMutation } from "../hooks/use-dealer-mutation";
import { statusBadge } from "../lib/labels";

/** The dealership somebody applied for, and its showrooms. */
export function DealershipCard({ dealership }: { dealership: Dealership }) {
  const { businessName, status, reason, branches } = dealership;
  const badge = statusBadge[status];
  return (
    <SectionCard
      icon={Building2}
      title={businessName}
      aside={<Badge variant={badge.variant}>{badge.label}</Badge>}
    >
      <div className="space-y-5 text-sm">
        {status === "pending" && (
          <p>We’re checking your papers. We’ll tell you here and under Notifications.</p>
        )}
        {reason && (
          <p>
            <strong>Why:</strong> {reason}
          </p>
        )}
        {branches.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {branches.map((branch) => (
              <li key={branch.id} className="flex items-start justify-between gap-3 p-3">
                <div>
                  <p className="font-semibold">{branch.showroomName}</p>
                  <p className="text-muted-foreground">
                    {branch.brand}, {branch.area}
                  </p>
                  {branch.reason && <p className="mt-1">Why: {branch.reason}</p>}
                </div>
                <Badge variant={statusBadge[branch.status].variant}>
                  {statusBadge[branch.status].label}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        {status === "approved" && <LinkShowroom />}
      </div>
    </SectionCard>
  );
}

function LinkShowroom() {
  const { sessionId } = useAuth();
  const id = useId();
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<LinkableShowroom | null>(null);
  const [evidence, setEvidence] = useState("");
  const text = search.trim();
  const found = useQuery({
    ...linkableShowroomsQuery(sessionId, text),
    enabled: Boolean(sessionId) && text.length >= 2 && !chosen,
    placeholderData: keepPreviousData,
  });
  const link = useDealerMutation(
    (showroom: LinkableShowroom) => dealers().requestBranch(showroom.id, evidence.trim()),
    "Sent. We check that it is yours.",
    () => {
      setChosen(null);
      setSearch("");
      setEvidence("");
    },
  );
  if (chosen) {
    return (
      <form
        className="space-y-3 rounded-lg border bg-muted/30 p-3"
        onSubmit={(event) => {
          event.preventDefault();
          link.mutate(chosen);
        }}
      >
        <p className="font-semibold">
          {chosen.name}, {chosen.area}
        </p>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-evidence`}>How can we see that it’s yours?</Label>
          <Input
            id={`${id}-evidence`}
            value={evidence}
            maxLength={500}
            placeholder="A link to the dealership agreement"
            onChange={(event) => setEvidence(event.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={link.isPending || evidence.trim().length < 3}>
            Ask for this showroom
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setChosen(null)}>
            Another one
          </Button>
        </div>
      </form>
    );
  }
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Add one of your showrooms</Label>
      <Input
        id={id}
        value={search}
        maxLength={80}
        placeholder="Its name or area"
        onChange={(event) => setSearch(event.target.value)}
        className="max-w-md"
      />
      {text.length >= 2 && found.data && (
        <ul className="max-w-md divide-y rounded-lg border">
          {found.data.map((showroom) => (
            <li key={showroom.id} className="flex items-center justify-between gap-3 p-3">
              <span>
                {showroom.name}, {showroom.area} ({showroom.brand})
              </span>
              <Button
                size="sm"
                variant="outline"
                aria-label={`Choose ${showroom.name}`}
                onClick={() => setChosen(showroom)}
              >
                Choose
              </Button>
            </li>
          ))}
          {found.data.length === 0 && (
            <li className="p-3 text-muted-foreground">
              None without a dealer. If yours is missing, write to us and we’ll add it.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
