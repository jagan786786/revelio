"use client";

import { KeyRound } from "lucide-react";
import { useId, useState } from "react";

import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dealers } from "@/services/fairquote";
import { useDealerMutation } from "../hooks/use-dealer-mutation";

/** For the people of a showroom: the code its owner gave them. */
export function JoinBranch() {
  const id = useId();
  const [code, setCode] = useState("");
  const join = useDealerMutation(
    () => dealers().joinBranch(code.trim()),
    "Welcome to the branch",
    () => setCode(""),
  );
  return (
    <SectionCard
      icon={KeyRound}
      title="Join a branch"
      description="Works for a showroom? Its owner gives you a code."
    >
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          join.mutate();
        }}
      >
        <div className="min-w-60 flex-1 space-y-1.5">
          <Label htmlFor={id}>Your code</Label>
          <Input
            id={id}
            value={code}
            autoComplete="off"
            maxLength={80}
            onChange={(event) => setCode(event.target.value)}
          />
        </div>
        <Button type="submit" disabled={join.isPending || code.trim().length < 8}>
          Join
        </Button>
      </form>
    </SectionCard>
  );
}
