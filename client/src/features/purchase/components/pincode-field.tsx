"use client";

import { LocateFixed } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PINCODE_PATTERN } from "@/services/fairquote";
import { useMyPlace } from "@/features/place";

/**
 * A pincode, typed or found from where the buyer is. Applied once all six digits are there, so half
 * of one is never looked up. Give it the pincode as its `key`.
 */
export function PincodeField({
  pincode,
  onChange,
}: {
  pincode: string;
  onChange: (pincode: string) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState(pincode);
  const { find, looking, problem } = useMyPlace(({ pincode: found }) => {
    setDraft(found);
    if (found !== pincode) onChange(found);
  });
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Pincode</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          inputMode="numeric"
          maxLength={6}
          value={draft}
          aria-describedby={problem ? `${id}-problem` : undefined}
          onChange={(event) => {
            const next = event.target.value.replace(/\D/g, "");
            setDraft(next);
            if (PINCODE_PATTERN.test(next) && next !== pincode) onChange(next);
          }}
          className="h-10 tabular-nums sm:w-28"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-10 shrink-0"
          aria-label="Use my location"
          title="Use my location"
          disabled={looking}
          onClick={find}
        >
          <LocateFixed />
        </Button>
      </div>
      {problem && (
        <p id={`${id}-problem`} role="status" className="max-w-44 text-xs text-muted-foreground">
          {problem}
        </p>
      )}
    </div>
  );
}
