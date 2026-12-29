"use client";

import { useQuery } from "@tanstack/react-query";
import {
  CarFront,
  ClipboardCheck,
  Clock,
  EyeOff,
  Inbox,
  Landmark,
  Store,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { SectionCard } from "@/components/shared/section-card";
import { StatGrid, StatTile } from "@/components/shared/stat-tile";
import { adminNav, routes } from "@/config/navigation";
import { usePermissions } from "@/features/account";
import { ListState } from "@/features/admin-shell";
import { componentLabel } from "@/lib/describe-tax-rule";
import { daysSince, formatDay } from "@/lib/dates";
import { overviewQuery, type AdminOverview, type AgedQuote } from "@/services/fairquote";

/** The numbers first, then the first few of each thing to fix, each with its link. */
export function OverviewScreen() {
  const { data, isPending, isError } = useQuery(overviewQuery());
  if (!data) return <ListState loading={isPending} failed={isError} empty={false} emptyText="" />;
  return (
    <>
      <Numbers overview={data} />
      {data.undelivered > 0 && (
        <p role="alert" className="flex gap-2 rounded-lg bg-danger-soft p-4 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          {data.undelivered} notifications or alerts couldn’t be delivered after many tries. Ask a
          developer to look at the outbox.
        </p>
      )}
      {data.undelivered === 0 && lateBy(data.oldestPendingAt) >= LATE_MINUTES && (
        <p role="alert" className="flex gap-2 rounded-lg bg-danger-soft p-4 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
          Notifications are {lateBy(data.oldestPendingAt)} minutes late. They go out by themselves
          once the problem is over; if this stays, tell a developer.
        </p>
      )}
      {/* Columns, not rows: a long list leaves no hole beside it. */}
      <div className="gap-6 md:columns-2 xl:columns-3 [&>*]:mb-6 [&>*]:break-inside-avoid">
        <ToCheck overview={data} />
        <ToFix overview={data} />
      </div>
      <Tools />
    </>
  );
}

const LATE_MINUTES = 10;
const lateBy = (since: string | null) =>
  since === null ? 0 : Math.floor((Date.now() - Date.parse(since)) / 60_000);

const waiting = (oldestAt: string | null) => {
  if (oldestAt === null) return "Nobody is waiting";
  const days = daysSince(oldestAt);
  return days === 0 ? "Oldest came in today" : `Oldest waits ${String(days)} days`;
};

function Numbers({ overview }: { overview: AdminOverview }) {
  const { newEnquiries, oldQuotes, hiddenQuotes, carsWithoutPrice, quoteAge } = overview;
  return (
    <StatGrid>
      <StatTile
        icon={Inbox}
        label="New enquiries"
        value={newEnquiries.total}
        hint={waiting(newEnquiries.oldestAt)}
        tone={newEnquiries.total > 0 ? "primary" : "neutral"}
      />
      <StatTile
        icon={Clock}
        label="Quotes getting old"
        value={oldQuotes.total}
        hint={`Collected over ${String(quoteAge.oldAfterDays)} days ago`}
        tone={oldQuotes.total > 0 ? "warning" : "neutral"}
      />
      <StatTile
        icon={EyeOff}
        label="Quotes hidden"
        value={hiddenQuotes.total}
        hint={`Over ${String(quoteAge.hiddenAfterDays)} days old`}
        tone={hiddenQuotes.total > 0 ? "danger" : "neutral"}
      />
      <StatTile
        icon={CarFront}
        label="Cars without a price"
        value={carsWithoutPrice.total}
        hint="Buyers can’t price them"
        tone={carsWithoutPrice.total > 0 ? "warning" : "neutral"}
      />
    </StatGrid>
  );
}

function ToFix({ overview }: { overview: AdminOverview }) {
  const { can } = usePermissions();
  const quotes = [...overview.hiddenQuotes.items, ...overview.oldQuotes.items];
  const quoteTotal = overview.hiddenQuotes.total + overview.oldQuotes.total;
  const { showroomsWithoutQuote, carsWithoutPrice } = overview;
  if (!can("offers:publish")) return null;
  return (
    <>
      <FixList icon={Clock} title="Collect new quotes" total={quoteTotal} shown={quotes.length}>
        {quotes.map((quote) => (
          <FixItem key={quote.id} href={quoteHref(quote)} title={quote.showroomName}>
            {quote.variantName}, collected {formatDay(quote.collectedOn)}
          </FixItem>
        ))}
      </FixList>
      <FixList
        icon={Store}
        title="Showrooms without a quote"
        total={showroomsWithoutQuote.total}
        shown={showroomsWithoutQuote.items.length}
      >
        {showroomsWithoutQuote.items.map((showroom) => (
          <FixItem key={showroom.id} href={routes.adminOffers} title={showroom.name}>
            {showroom.area}
          </FixItem>
        ))}
      </FixList>
      <FixList
        icon={CarFront}
        title="Cars without a price"
        total={carsWithoutPrice.total}
        shown={carsWithoutPrice.items.length}
      >
        {carsWithoutPrice.items.map((car) => (
          <FixItem key={car.id} href={routes.adminPrices} title={car.name}>
            Publish its ex-showroom price
          </FixItem>
        ))}
      </FixList>
    </>
  );
}

/** What buyers don't get, or shouldn't rely on, until someone has looked at it. */
function ToCheck({ overview }: { overview: AdminOverview }) {
  const { can } = usePermissions();
  const { quotesToReview, unreviewedRules, casesWithoutRule } = overview;
  if (!can("offers:review") && !can("rules:manage")) return null;
  return (
    <>
      <FixList
        icon={ClipboardCheck}
        title="Quotes to review"
        total={quotesToReview.total}
        shown={quotesToReview.items.length}
      >
        {quotesToReview.items.map((quote) => (
          <FixItem
            key={quote.id}
            href={`${quoteHref(quote)}&review=true`}
            title={quote.showroomName}
          >
            {quote.variantName}, hidden from buyers until approved
          </FixItem>
        ))}
      </FixList>
      <FixList
        icon={TriangleAlert}
        title="Buyers without a price"
        total={casesWithoutRule.total}
        shown={casesWithoutRule.items.length}
      >
        {casesWithoutRule.items.map((item) => (
          <FixItem
            key={`${item.variantId}-${item.stateCode}-${item.problem}`}
            href={routes.adminRules}
            title={`${item.name}, ${item.stateCode}`}
          >
            {item.problem}
          </FixItem>
        ))}
      </FixList>
      <FixList
        icon={Landmark}
        title="Tax rules to check"
        total={unreviewedRules.total}
        shown={unreviewedRules.items.length}
      >
        {unreviewedRules.items.map((rule) => (
          <FixItem
            key={rule.id}
            href={routes.adminRules}
            title={`${componentLabel(rule.component)}, ${rule.place}`}
          >
            Compare it with {rule.source}
          </FixItem>
        ))}
      </FixList>
    </>
  );
}

const quoteHref = ({ showroomId }: AgedQuote) =>
  `${routes.adminOffers}?showroom=${encodeURIComponent(showroomId)}`;

function FixList({
  icon,
  title,
  total,
  shown,
  children,
}: {
  icon: typeof Clock;
  title: string;
  total: number;
  shown: number;
  children: ReactNode;
}) {
  return (
    <SectionCard icon={icon} title={title} bodyClassName="p-0 sm:p-0">
      {total === 0 ? (
        <p className="px-5 py-4 text-sm text-muted-foreground sm:px-6">All done.</p>
      ) : (
        <ul className="divide-y">{children}</ul>
      )}
      {total > shown && (
        <p className="border-t px-5 py-3 text-xs text-muted-foreground sm:px-6">
          And {total - shown} more
        </p>
      )}
    </SectionCard>
  );
}

function FixItem({ href, title, children }: { href: string; title: string; children: ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        className="block px-5 py-3 text-sm transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none sm:px-6"
      >
        <span className="font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{children}</span>
      </Link>
    </li>
  );
}

/** Every tool this person may use. On a phone, where there is no sidebar, this is the way in. */
function Tools() {
  const { can } = usePermissions();
  const tools = adminNav.filter(
    (item) => item.href !== routes.adminHome && (!item.permission || can(item.permission)),
  );
  return (
    <nav aria-label="Admin tools" className="grid grid-cols-2 gap-3 md:hidden">
      {tools.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          className="flex items-center gap-2 rounded-xl border bg-card p-3 text-sm font-medium shadow-sm"
        >
          <Icon className="size-4 text-primary" aria-hidden /> {label}
        </Link>
      ))}
    </nav>
  );
}
