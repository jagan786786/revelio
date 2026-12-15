"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

/** The only interactive part of the negotiation pack's header. */
export function PrintButton() {
  return (
    <Button variant="outline" onClick={() => window.print()}>
      <Printer />
      Print or save PDF
    </Button>
  );
}
