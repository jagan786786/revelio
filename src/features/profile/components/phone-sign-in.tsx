"use client";

import { ArrowRight, LockKeyhole, Phone } from "lucide-react";
import { useState, type FormEvent } from "react";

import { InfoNote } from "@/components/shared/info-note";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";

const MOBILE_PATTERN = /^[6-9]\d{9}$/;
const OTP_LENGTH = 6;

export function PhoneSignIn({ onSignedIn }: { onSignedIn: (phone: string) => void }) {
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [error, setError] = useState("");

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (step === "phone") {
      if (!MOBILE_PATTERN.test(phone)) {
        setError("Enter a valid 10-digit Indian mobile number.");
        return;
      }
      setStep("otp");
      return;
    }
    if (otp.length !== OTP_LENGTH) {
      setError("Enter the 6-digit code.");
      return;
    }
    onSignedIn(phone);
  };

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <span className="mb-2 flex size-11 items-center justify-center rounded-xl bg-accent text-primary">
          <Phone className="size-5" aria-hidden />
        </span>
        <CardTitle className="text-lg">Sign in with your phone</CardTitle>
        <CardDescription>
          {step === "phone"
            ? "Save your quote checks and contribute local prices."
            : `Demo mode: enter any 6 digits sent to +91 ${phone}.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {step === "phone" ? (
            <div className="space-y-2">
              <Label htmlFor="phone">Mobile number</Label>
              <div className="flex gap-2">
                <span className="flex h-10 items-center rounded-md border bg-muted px-3 text-sm">
                  +91
                </span>
                <Input
                  id="phone"
                  inputMode="tel"
                  autoComplete="tel-national"
                  maxLength={10}
                  placeholder="10-digit mobile number"
                  value={phone}
                  aria-invalid={Boolean(error)}
                  onChange={(event) => setPhone(event.target.value.replace(/\D/g, ""))}
                  className="h-10"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="otp">One-time code</Label>
              <InputOTP id="otp" maxLength={OTP_LENGTH} value={otp} onChange={setOtp} autoFocus>
                <InputOTPGroup>
                  {Array.from({ length: OTP_LENGTH }, (_, index) => (
                    <InputOTPSlot key={index} index={index} className="size-11 text-base" />
                  ))}
                </InputOTPGroup>
              </InputOTP>
              <Button
                type="button"
                variant="link"
                className="h-auto p-0 text-xs"
                onClick={() => setStep("phone")}
              >
                Change number
              </Button>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <Button type="submit" className="h-10 w-full">
            {step === "phone" ? "Send code" : "Verify and continue"}
            <ArrowRight />
          </Button>
        </form>
        <InfoNote icon={LockKeyhole} tone="success" className="mt-5">
          No spam calls. Your number is never shared with dealers.
        </InfoNote>
      </CardContent>
    </Card>
  );
}
