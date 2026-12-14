"use client";

import { Mail, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import type { Account } from "@/features/account/hooks/use-account";
import { fullNameSchema } from "@/features/auth/lib/validation";
import { Field, FormFooter } from "./field";

/**
 * The name is editable here; the email is managed in the Security tab, because changing it
 * needs Clerk to verify the new address first.
 */
export function ProfileForm({
  account,
  onSave,
  onManageEmail,
}: {
  account: Account;
  onSave: (firstName: string, lastName: string) => Promise<void>;
  onManageEmail: () => void;
}) {
  const [firstName, setFirstName] = useState(account.firstName);
  const [lastName, setLastName] = useState(account.lastName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = firstName !== account.firstName || lastName !== account.lastName;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = fullNameSchema.safeParse(`${firstName} ${lastName}`.trim());
    if (!firstName.trim()) return setError("Enter your first name.");
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Check your name.");
    setError(null);
    setSaving(true);
    try {
      await onSave(firstName.trim(), lastName.trim());
      toast.success("Profile saved");
    } catch {
      toast.error("Couldn’t save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      id="profile"
      icon={UserRound}
      title="Profile"
      description="How we address you across FairQuote."
    >
      <form
        onSubmit={(event) => void submit(event)}
        noValidate
        className="grid gap-4 sm:grid-cols-2"
      >
        <Field
          id="profile-first-name"
          label="First name"
          autoComplete="given-name"
          value={firstName}
          onChange={(event) => setFirstName(event.target.value)}
          aria-invalid={Boolean(error)}
          hint={error && <span className="text-danger">{error}</span>}
        />
        <Field
          id="profile-last-name"
          label="Last name"
          autoComplete="family-name"
          value={lastName}
          onChange={(event) => setLastName(event.target.value)}
        />
        <div className="space-y-1.5 sm:col-span-2">
          <p className="text-sm font-medium">Email</p>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/40 px-3 py-2.5">
            <span className="flex min-w-0 items-center gap-2 text-sm">
              <Mail className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="truncate">{account.email}</span>
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={onManageEmail}>
              Change in Security
            </Button>
          </div>
        </div>
        <div className="sm:col-span-2">
          <FormFooter dirty={dirty}>
            <Button type="submit" disabled={!dirty || saving}>
              Save profile
            </Button>
          </FormFooter>
        </div>
      </form>
    </SectionCard>
  );
}
