import type { ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FieldProps = {
  id: string;
  label: string;
  hint?: ReactNode;
} & Omit<React.ComponentProps<typeof Input>, "id">;

/** A labelled input with an optional hint underneath. */
export function Field({ id, label, hint, ...input }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        className="h-10"
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...input}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

/** The save row at the bottom of a settings form. */
export function FormFooter({ dirty, children }: { dirty: boolean; children?: ReactNode }) {
  return (
    <div className="-mx-5 -mb-4 mt-6 flex items-center justify-between gap-3 border-t bg-muted/30 px-5 py-3 sm:-mx-6 sm:px-6">
      <p className="text-xs text-muted-foreground">
        {dirty ? "You have unsaved changes." : "Saved on this device."}
      </p>
      {children}
    </div>
  );
}
