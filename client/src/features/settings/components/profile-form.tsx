"use client";

import { UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { sessionActions, type Profile } from "@/providers/session-store";
import { Field, FormFooter } from "./field";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[6-9]\d{9}$/;

export function ProfileForm({ profile }: { profile: Profile }) {
  const [draft, setDraft] = useState(profile);
  const [errors, setErrors] = useState<Partial<Record<keyof Profile, string>>>({});
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile);

  const set = (key: keyof Profile) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setDraft((current) => ({ ...current, [key]: event.target.value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: typeof errors = {};
    if (!draft.name.trim()) next.name = "Enter your name.";
    if (!EMAIL_PATTERN.test(draft.email.trim()))
      next.email = "Enter an email like name@example.com.";
    if (draft.phone && !PHONE_PATTERN.test(draft.phone))
      next.phone = "Enter a 10-digit Indian mobile number.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    sessionActions.updateProfile({ ...draft, name: draft.name.trim(), email: draft.email.trim() });
    toast.success("Profile saved");
  };

  return (
    <SectionCard
      id="profile"
      icon={UserRound}
      title="Profile"
      description="How we address you, and where to reach you about your car."
    >
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field
          id="profile-name"
          label="Full name"
          autoComplete="name"
          value={draft.name}
          onChange={set("name")}
          aria-invalid={Boolean(errors.name)}
          hint={errors.name && <span className="text-danger">{errors.name}</span>}
        />
        <Field
          id="profile-email"
          label="Email"
          type="email"
          autoComplete="email"
          value={draft.email}
          onChange={set("email")}
          aria-invalid={Boolean(errors.email)}
          hint={
            errors.email ? (
              <span className="text-danger">{errors.email}</span>
            ) : (
              "For your saved checks and alerts."
            )
          }
        />
        <Field
          id="profile-phone"
          label="Mobile (optional)"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="10-digit number"
          value={draft.phone}
          onChange={set("phone")}
          aria-invalid={Boolean(errors.phone)}
          hint={
            errors.phone ? (
              <span className="text-danger">{errors.phone}</span>
            ) : (
              "Never shared with dealers."
            )
          }
        />
        <Field
          id="profile-city"
          label="City"
          autoComplete="address-level2"
          value={draft.city}
          onChange={set("city")}
        />
        <div className="sm:col-span-2">
          <FormFooter dirty={dirty}>
            <Button type="submit" disabled={!dirty}>
              Save profile
            </Button>
          </FormFooter>
        </div>
      </form>
    </SectionCard>
  );
}
