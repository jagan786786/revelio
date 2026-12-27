"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { QuotationDetails } from "@/components/shared/quotation-details";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { BuyerContactForm, useBuyerContact } from "@/features/enquiries";
import { ReportPurchaseLink } from "@/features/purchase-reports";
import { formatMoment, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import { boughtAs } from "@/lib/owner-type";
import { CONTACT_CHANNELS, quoteRequestQuery, type QuoteRequest } from "@/services/fairquote";
import { useCancelRequest, useChooseOffer } from "../hooks/use-quote-requests";
import { rankOffers, stateBadge, type Offer } from "../lib/state";

/** One request with every price it got, for the buyer only. */
export function RequestOffers({ id, onClose }: { id: string; onClose: () => void }) {
  const { sessionId } = useAuth();
  const { data, error } = useQuery({
    ...quoteRequestQuery(sessionId, id),
    enabled: Boolean(sessionId),
  });
  const back = (
    <Button variant="outline" size="sm" onClick={onClose}>
      <ArrowLeft /> All requests
    </Button>
  );
  if (!data) {
    return error ? (
      <EmptyState
        icon={MessagesSquare}
        title="We can’t open this request"
        description={error.message}
        action={back}
      />
    ) : (
      <CardSkeleton label="Loading the prices…" rows={6} />
    );
  }
  return (
    <div className="space-y-6">
      {back}
      <Summary request={data} />
      {rankOffers(data, todayInIndia()).map((offer) => (
        <OfferCard key={offer.id} request={data} offer={offer} />
      ))}
    </div>
  );
}

function Summary({ request }: { request: QuoteRequest }) {
  const [sure, setSure] = useState(false);
  const cancel = useCancelRequest(request.id);
  const { label, variant } = stateBadge[request.state];
  const active = request.state === "open" || request.state === "closed";
  return (
    <SectionCard
      icon={MessagesSquare}
      title={request.variantName}
      description={`Bought ${boughtAs[request.ownerType]}, ${request.payment === "loan" ? "on a loan" : "in cash"}${request.hasExchange ? ", with a car to trade in" : ""}, pincode ${request.pincode}`}
      aside={<Badge variant={variant}>{label}</Badge>}
    >
      <div className="space-y-3 text-sm">
        <p>
          {request.answered} of {request.asked} showrooms answered.
          {request.state === "open" && ` They have until ${formatMoment(request.deadline)}.`}
          {active && " You can choose a price at any time while it stands."}
        </p>
        {request.chosen && (
          <p role="status">
            You agreed on {formatMoment(request.chosen.consentedAt)} to share your name and number
            with the showroom you chose. Follow it under{" "}
            <Link
              href={`${routes.settings}?tab=enquiries`}
              className="font-semibold text-primary hover:underline"
            >
              My enquiries
            </Link>
            .
          </p>
        )}
        {request.chosen && (
          <ReportPurchaseLink quote={{ type: "private_offer", requestId: request.id }} />
        )}
        {active &&
          (sure ? (
            <div className="flex flex-wrap items-center gap-2">
              <span>Cancel it? No price can be chosen after that.</span>
              <Button
                size="sm"
                variant="destructive"
                disabled={cancel.isPending}
                onClick={() => cancel.mutate()}
              >
                Yes, cancel it
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSure(false)}>
                Keep it
              </Button>
            </div>
          ) : (
            <Button size="sm" variant="ghost" className="-ml-3" onClick={() => setSure(true)}>
              Cancel this request
            </Button>
          ))}
      </div>
    </SectionCard>
  );
}

function OfferCard({ request, offer }: { request: QuoteRequest; offer: Offer }) {
  const { latest, versions } = offer;
  const [choosing, setChoosing] = useState(false);
  const chosen = request.chosen?.responseId === offer.id;
  const mayChoose = offer.valid && (request.state === "open" || request.state === "closed");
  return (
    <SectionCard
      id={`offer-${offer.id}`}
      title={offer.showroomName}
      description={offer.area}
      aside={
        <div className="flex flex-wrap justify-end gap-2">
          {chosen && <Badge variant="success">Your choice</Badge>}
          {offer.lowest && <Badge variant="success">Lowest</Badge>}
          {!offer.available && <Badge variant="muted">Not on FairQuote now</Badge>}
          {latest && !offer.valid && offer.available && <Badge variant="muted">Ran out</Badge>}
        </div>
      }
    >
      {!latest ? (
        <p className="text-sm text-muted-foreground">
          {request.state === "open" ? "No price yet." : "They didn’t give a price."}
        </p>
      ) : (
        <div className="space-y-4">
          <QuotationDetails quotation={latest} />
          {latest.check && latest.check.overcharge > 0 && (
            <p className="text-sm text-warning">
              Its charges are {formatRupees(latest.check.overcharge)} above our fair price, before
              discounts.
            </p>
          )}
          {latest.check && latest.check.missing.length > 0 && (
            <p className="text-sm text-warning">
              Not on it: {latest.check.missing.join(", ")}. Ask before you compare.
            </p>
          )}
          {versions.length > 1 && (
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">Earlier prices</summary>
              <ul className="mt-2 space-y-1 text-muted-foreground">
                {versions.slice(1).map((version) => (
                  <li key={version.version}>
                    {formatMoment(version.createdAt)}: {formatRupees(version.payable)}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {mayChoose &&
            (choosing ? (
              <Choose
                // A new price meanwhile: what they agreed to isn't on offer any more.
                key={latest.version}
                requestId={request.id}
                offer={offer}
                version={latest.version}
                onClose={() => setChoosing(false)}
              />
            ) : (
              <Button onClick={() => setChoosing(true)}>Choose {offer.showroomName}</Button>
            ))}
        </div>
      )}
    </SectionCard>
  );
}

function Choose({
  requestId,
  offer,
  version,
  onClose,
}: {
  requestId: string;
  offer: Offer;
  version: number;
  onClose: () => void;
}) {
  const form = useBuyerContact();
  const choose = useChooseOffer(requestId, onClose);
  return (
    <BuyerContactForm
      form={form}
      recipient={offer.showroomName}
      channels={[...CONTACT_CHANNELS]}
      submitLabel="Choose this price"
      sending={choose.isPending}
      onCancel={onClose}
      onSubmit={form.handleSubmit(({ buyerName, phone, preferredContact, message }) =>
        choose.mutate({
          ...{ responseId: offer.id, version, buyerName, phone, preferredContact },
          message: message || null,
        }),
      )}
    />
  );
}
