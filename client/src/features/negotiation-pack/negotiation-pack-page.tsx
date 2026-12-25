import { Suspense } from "react";

import { PageHeader } from "@/components/shared/page-header";
import { NegotiationPackScreen } from "./components/negotiation-pack-screen";
import { PrintButton } from "./components/print-button";

/** Server shell: static header, with the print button and the pack itself in the browser. */
export function NegotiationPackPage() {
  return (
    <>
      <PageHeader
        title="Negotiation pack"
        description="Your target price and what to say, built from your quote. Check it on your phone or print it before you go."
        className="print:hidden"
        actions={<PrintButton />}
      />
      {/* Which quote is read from the URL, which needs a Suspense boundary to prerender. */}
      <Suspense>
        <NegotiationPackScreen />
      </Suspense>
    </>
  );
}
