import { FileCheck2, LogOut, UserRound } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type ContributionsProps = {
  phone: string;
  onSignOut: () => void;
};

export function Contributions({ phone, onSignOut }: ContributionsProps) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardContent className="flex items-center gap-4 p-5">
          <span className="flex size-12 items-center justify-center rounded-full bg-accent text-primary">
            <UserRound className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="whitespace-nowrap font-semibold">+91 {phone}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Demo profile · signed in</p>
          </div>
          <Button variant="ghost" size="sm" onClick={onSignOut}>
            <LogOut />
            Sign out
          </Button>
        </CardContent>
      </Card>

      <section aria-labelledby="contributions">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="contributions" className="text-lg font-bold">
              Your contributions
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Quote checks and community points
            </p>
          </div>
          <Badge variant="info">120 points</Badge>
        </div>
        <Card className="mt-4">
          <CardContent className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-primary">
                <FileCheck2 className="size-4" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold">Mahindra Thar LX 4WD AT · sample quote</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Uploaded today · Hyderabad</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="success">Verified</Badge>
              <span className="text-xs font-semibold text-success">+120 points</span>
            </div>
          </CardContent>
        </Card>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="border-l-2 border-success pl-4">
            <p className="text-sm font-semibold">Unlocked: price history</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Your contribution helps show how local prices change over time.
            </p>
          </div>
          <div className="border-l-2 border-primary pl-4">
            <p className="text-sm font-semibold">Demo contribution</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Sample data · not uploaded to a live service.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
