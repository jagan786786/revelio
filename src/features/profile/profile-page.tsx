"use client";

import { Upload } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Contributions } from "./components/contributions";
import { PhoneSignIn } from "./components/phone-sign-in";

export function ProfilePage() {
  const [phone, setPhone] = useState<string | null>(null);

  return (
    <>
      <PageHeader
        eyebrow="Your profile"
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
      <section className="mx-auto mt-10 flex max-w-3xl flex-col justify-between gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-bold">Bought your car?</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload your final invoice and help the next buyer negotiate.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() =>
            toast.info("Invoice contributions are in demo mode. Nothing was uploaded.")
          }
        >
          <Upload />
          Contribute an invoice
        </Button>
      </section>
    </>
  );
}
