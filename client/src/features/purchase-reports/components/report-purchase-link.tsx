"use client";

import { Receipt } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { usePermissions } from "@/features/account";
import { isLiveApi, type AcceptedQuote } from "@/services/fairquote";
import { purchaseFormHref } from "../lib/links";

/** From a quote to "what did you pay in the end?". */
export function ReportPurchaseLink({ quote }: { quote: AcceptedQuote }) {
  const { can } = usePermissions();
  if (!isLiveApi() || !can("purchase-reports:own")) return null;
  return (
    <Button asChild variant="outline">
      <Link href={purchaseFormHref(quote)}>
        <Receipt /> I bought this car
      </Link>
    </Button>
  );
}
