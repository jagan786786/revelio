"use client";

import { useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { Contributions } from "./components/contributions";
import { PhoneSignIn } from "./components/phone-sign-in";

export function ProfilePage() {
  const [phone, setPhone] = useState<string | null>(null);

  return (
    <>
      <PageHeader
        title="Your research stays yours."
        description="Keep track of quote checks and help the next buyer understand local prices."
      />
      {phone ? (
        <Contributions phone={phone} onSignOut={() => setPhone(null)} />
      ) : (
        <PhoneSignIn
          onSignedIn={(signedInPhone) => {
            setPhone(signedInPhone);
            toast.success("Signed in");
          }}
        />
      )}
    </>
  );
}
