"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowDownRight,
  ArrowRight,
  BadgeCheck,
  Banknote,
  BookOpen,
  CarFront,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  FileCheck2,
  FileUp,
  Gauge,
  IndianRupee,
  LockKeyhole,
  Map,
  MapPin,
  Menu,
  MessageCircle,
  Minus,
  Navigation,
  Phone,
  Plus,
  ShieldCheck,
  Sparkles,
  Store,
  Upload,
  X,
} from "lucide-react";

import fairquoteCar from "@/assets/fairquote-suv.jpg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  cars,
  defaultVariantId,
  explanationBuckets,
  samplePincode,
  type FairPriceResponse,
  type PriceLine,
  type QuoteUploadResponse,
  type Showroom,
} from "@/services/fairquote-data";
import {
  calculateFairPrice,
  getFairPrice,
  getSampleQuote,
  getShowroomComparison,
  indianRupees,
  shortRupees,
  uploadQuote,
} from "@/services/fairquote";

type AppView = "home" | "checker" | "calculator" | "compare" | "pack" | "profile" | "explainer";

const routeByView: Record<AppView, string> = {
  home: "/",
  checker: "/quote-checker",
  calculator: "/calculator",
  compare: "/compare",
  pack: "/negotiation-pack",
  profile: "/profile",
  explainer: "/how-we-calculate",
};

const navItems: { key: AppView; label: string; shortLabel: string; icon: typeof Gauge }[] = [
  { key: "home", label: "Home", shortLabel: "Home", icon: Gauge },
  { key: "checker", label: "Check quote", shortLabel: "Check", icon: FileCheck2 },
  { key: "compare", label: "Compare", shortLabel: "Compare", icon: Store },
  { key: "profile", label: "Profile", shortLabel: "Profile", icon: Phone },
];

const viewPath = (pathname: string): AppView => {
  if (pathname.includes("quote-checker")) return "checker";
  if (pathname.includes("calculator")) return "calculator";
  if (pathname.includes("compare")) return "compare";
  if (pathname.includes("negotiation-pack")) return "pack";
  if (pathname.includes("profile")) return "profile";
  if (pathname.includes("how-we-calculate")) return "explainer";
  return "home";
};

export function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const currentView = viewPath(pathname);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5" aria-label="FairQuote home">
            <span className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <CarFront className="size-5" />
            </span>
            <span className="text-lg font-bold tracking-normal">FairQuote</span>
            <span className="hidden rounded-sm bg-muted px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground sm:inline-flex">
              Hyderabad demo
            </span>
          </Link>
          <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
            {navItems.map(({ key, label, icon: Icon }) => (
              <Button
                key={key}
                asChild
                variant="ghost"
                size="sm"
                className={currentView === key ? "bg-accent text-primary" : "text-muted-foreground"}
              >
                <Link href={routeByView[key]}>
                  <Icon className="size-4" />
                  {label}
                </Link>
              </Button>
            ))}
          </nav>
          <Button asChild size="sm" className="hidden md:inline-flex">
            <Link href="/quote-checker">
              <Upload className="size-4" />
              Check my quote
            </Link>
          </Button>
          <Link
            href="/profile"
            className="flex size-9 items-center justify-center rounded-md border border-border text-muted-foreground md:hidden"
            aria-label="Open profile"
          >
            <Menu className="size-4" />
          </Link>
        </div>
      </header>
      <main className="mx-auto min-h-[calc(100vh-68px)] max-w-7xl px-4 pb-24 pt-5 sm:px-6 sm:pt-8 md:pb-12 lg:px-8">
        {children}
      </main>
      <nav
        aria-label="Bottom navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border bg-card/95 px-2 pb-[max(env(safe-area-inset-bottom),0.35rem)] pt-2 backdrop-blur md:hidden"
      >
        {navItems.map(({ key, shortLabel, icon: Icon }) => (
          <Button
            key={key}
            asChild
            variant="ghost"
            className={`h-12 flex-col gap-1 rounded-sm px-1 text-[11px] ${currentView === key ? "text-primary" : "text-muted-foreground"}`}
          >
            <Link href={routeByView[key]} aria-current={currentView === key ? "page" : undefined}>
              <Icon className="size-[18px]" />
              {shortLabel}
            </Link>
          </Button>
        ))}
      </nav>
    </div>
  );
}

function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-primary">
          {eyebrow}
        </p>
        <h1 className="max-w-3xl text-2xl font-bold leading-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}

function SourceNote({ children }: { children: ReactNode }) {
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-[11px] leading-4 text-muted-foreground">
      <ShieldCheck className="size-3.5 shrink-0 text-success" />
      {children}
    </p>
  );
}

function StatusPill({
  type,
  children,
}: {
  type: "fixed" | "range" | "optional" | "verified" | "estimated";
  children: ReactNode;
}) {
  const styles = {
    fixed: "bg-success/10 text-success",
    verified: "bg-success/10 text-success",
    range: "bg-warning/20 text-warning-foreground",
    estimated: "bg-muted text-muted-foreground",
    optional: "bg-danger/10 text-danger",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 text-[11px] font-semibold ${styles[type]}`}
    >
      {children}
    </span>
  );
}

function SectionTitle({ title, tag, note }: { title: string; tag: ReactNode; note?: string }) {
  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-bold text-foreground">{title}</h3>
        {tag}
      </div>
      {note && <span className="text-[11px] text-muted-foreground">{note}</span>}
    </div>
  );
}

function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const duration = 850;
    const animate = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      setShown(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span className="savings-count tabular-nums">{indianRupees(shown)}</span>;
}

function PriceLineItem({
  line,
  editable = false,
  expanded = false,
  onToggle,
  onDealerChange,
}: {
  line: PriceLine;
  editable?: boolean;
  expanded?: boolean;
  onToggle?: () => void;
  onDealerChange?: (value: number) => void;
}) {
  const labelTag =
    line.bucket === "fixed" ? (
      <StatusPill type="fixed">Fixed</StatusPill>
    ) : line.bucket === "range" ? (
      <StatusPill type="range">Market</StatusPill>
    ) : (
      <StatusPill type="optional">Optional</StatusPill>
    );
  const difference = line.dealerAmount - line.fairAmount;
  return (
    <div className="border-b border-border last:border-b-0">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(90px,130px)_minmax(100px,145px)_34px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-medium text-foreground">{line.label}</span>
            {labelTag}
          </div>
          <p className="mt-1 text-[10px] leading-4 text-muted-foreground">{line.source}</p>
        </div>
        {editable ? (
          <Input
            aria-label={`${line.label} dealer amount`}
            inputMode="numeric"
            type="number"
            min="0"
            className="h-9 w-[112px] text-right text-sm tabular-nums sm:w-auto"
            value={line.dealerAmount}
            onChange={(event) => onDealerChange?.(Number(event.target.value) || 0)}
          />
        ) : (
          <div className="text-right text-sm font-semibold tabular-nums">
            {indianRupees(line.dealerAmount)}
          </div>
        )}
        {!editable && (
          <div className="col-span-2 flex justify-between gap-4 text-xs sm:col-span-1 sm:block sm:text-right">
            <span className="text-muted-foreground sm:hidden">Fair price</span>
            <span className="text-sm font-semibold tabular-nums">
              {line.bucket === "optional" ? "₹0" : indianRupees(line.fairAmount)}
            </span>
            {difference > 100 && (
              <span className="ml-2 block text-[11px] font-medium text-warning-foreground">
                +{indianRupees(difference)}
              </span>
            )}
          </div>
        )}
        {onToggle && (
          <Button
            variant="ghost"
            size="icon"
            className="col-start-2 row-start-1 size-8 sm:col-start-4 sm:row-auto"
            aria-label={`${expanded ? "Hide" : "Show"} details for ${line.label}`}
            aria-expanded={expanded}
            onClick={onToggle}
          >
            <ChevronDown
              className={`size-4 transition-transform ${expanded ? "rotate-180" : ""}`}
            />
          </Button>
        )}
        {editable && (
          <span className="col-span-2 text-right text-[10px] text-muted-foreground sm:col-span-1">
            Dealer quoted amount
          </span>
        )}
      </div>
      {expanded && (
        <div className="mb-3 rounded-sm bg-muted/70 p-3 text-sm">
          <p className="text-foreground">{line.explanation}</p>
          {line.whatToSay && (
            <p className="mt-2 flex gap-2 text-primary">
              <MessageCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                <span className="font-semibold">Try saying: </span>“{line.whatToSay}”
              </span>
            </p>
          )}
          <Link
            href="/how-we-calculate"
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary"
          >
            How we calculate <ArrowRight className="size-3" />
          </Link>
        </div>
      )}
    </div>
  );
}

function PriceBucket({
  title,
  type,
  lines,
  source,
  onInfo,
}: {
  title: string;
  type: "fixed" | "range" | "optional";
  lines: PriceLine[];
  source: string;
  onInfo?: () => void;
}) {
  const total = lines.reduce((sum, line) => sum + line.fairAmount, 0);
  return (
    <section className="border-t border-border pt-4 first:border-0 first:pt-0">
      <SectionTitle
        title={title}
        tag={
          <StatusPill type={type}>
            {type === "fixed" ? "Required" : type === "range" ? "Shop around" : "Your choice"}
          </StatusPill>
        }
        note={type === "fixed" ? "Same at every showroom" : undefined}
      />
      <div className="divide-y divide-border">
        {lines.map((line) => (
          <PriceLineItem key={line.id} line={line} onToggle={onInfo ? () => onInfo() : undefined} />
        ))}
      </div>
      {type !== "optional" && (
        <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-sm font-semibold">
          <span>{type === "fixed" ? "Must pay" : "Typical price"}</span>
          <span className="tabular-nums">
            {type === "range"
              ? `${indianRupees(lines[0]?.fairAmount ?? 0)} – ${indianRupees(Math.round((lines[0]?.fairAmount ?? 0) * 1.16))}`
              : indianRupees(total)}
          </span>
        </div>
      )}
      <SourceNote>{source}</SourceNote>
    </section>
  );
}

function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-sm font-semibold text-foreground">
      {children}
    </label>
  );
}

function SegmentedChoice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: typeof Banknote }[];
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">{label}</p>
      <div
        className="grid grid-cols-2 gap-2 rounded-sm bg-muted p-1"
        role="group"
        aria-label={label}
      >
        {options.map(({ value: option, label: optionLabel, icon: Icon }) => (
          <Button
            key={option}
            type="button"
            variant={value === option ? "default" : "ghost"}
            className="h-10"
            onClick={() => onChange(option)}
            aria-pressed={value === option}
          >
            {Icon && <Icon className="size-4" />}
            {optionLabel}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function HomeScreen() {
  return (
    <>
      <section className="relative isolate flex min-h-[390px] overflow-hidden rounded-md bg-primary sm:min-h-[440px]">
        <Image
          src={fairquoteCar}
          alt="A car parked outside a Hyderabad showroom"
          fill
          priority
          sizes="100vw"
          placeholder="blur"
          className="-z-20 object-cover object-center"
        />
        <div className="absolute inset-0 -z-10 bg-primary/80" />
        <div className="flex w-full flex-col justify-center px-6 py-10 text-primary-foreground sm:px-12 lg:max-w-[700px] lg:px-16">
          <span className="mb-5 inline-flex w-fit items-center gap-2 rounded-sm border border-primary-foreground/30 px-3 py-1.5 text-xs font-medium">
            <ShieldCheck className="size-4" /> A clearer way to buy your first car
          </span>
          <h1 className="max-w-[620px] text-3xl font-bold leading-tight sm:text-5xl">
            Is your car quote fair? Find out in 30 seconds.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-primary-foreground/85">
            See what you must pay by law, what’s negotiable, and what you can refuse.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" variant="secondary" className="h-12">
              <Link href="/quote-checker">
                <Upload className="size-4" />
                Upload a dealer quote
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-12 border-primary-foreground/40 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
            >
              <Link href="/calculator">
                <IndianRupee className="size-4" />
                Calculate fair price
              </Link>
            </Button>
          </div>
          <p className="mt-5 flex items-center gap-2 text-xs text-primary-foreground/80">
            <LockKeyhole className="size-3.5" />
            No spam calls. We never sell your number to dealers.
          </p>
        </div>
      </section>

      <section className="grid gap-8 border-b border-border py-10 md:grid-cols-[1fr_auto] md:items-center md:py-12">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            From quote to confident buyer
          </p>
          <h2 className="mt-2 text-xl font-bold sm:text-2xl">
            Three steps. Every charge explained.
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-3">
            {[
              { number: "01", title: "Upload quote", detail: "A photo or PDF is enough." },
              {
                number: "02",
                title: "See every charge",
                detail: "Know what’s fixed, fair, or optional.",
              },
              {
                number: "03",
                title: "Walk in prepared",
                detail: "Take a calm script to the showroom.",
              },
            ].map((step, index) => (
              <div key={step.number} className="flex gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-accent text-xs font-bold text-primary">
                  {step.number}
                </span>
                <div>
                  <h3 className="text-sm font-semibold">{step.title}</h3>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{step.detail}</p>
                </div>
                {index < 2 && (
                  <ArrowRight className="ml-auto hidden size-4 text-muted-foreground sm:block" />
                )}
              </div>
            ))}
          </div>
        </div>
        <aside className="border-l-2 border-success pl-5 md:max-w-[250px]">
          <p className="text-xs font-medium text-muted-foreground">Hyderabad buyer community</p>
          <p className="mt-1 text-2xl font-bold text-success">₹27,000</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            average reported savings when buyers compared quotes.
          </p>
          <p className="mt-2 text-[10px] text-muted-foreground">
            Illustrative community sample · demo data
          </p>
        </aside>
      </section>
      <section className="flex flex-col items-start justify-between gap-4 py-8 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-semibold">Want the rules behind the numbers?</p>
          <p className="mt-1 text-sm text-muted-foreground">
            See how fixed fees, insurance, and optional add-ons are calculated.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/how-we-calculate">
            How we calculate <ArrowRight className="size-4" />
          </Link>
        </Button>
      </section>
    </>
  );
}

export function CalculatorScreen() {
  const [variantId, setVariantId] = useState(defaultVariantId);
  const [pincode, setPincode] = useState(samplePincode);
  const [ownerType, setOwnerType] = useState<"individual" | "company">("individual");
  const [loan, setLoan] = useState(true);
  const [price, setPrice] = useState<FairPriceResponse>(() => calculateFairPrice());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const runCalculation = async () => {
    setLoading(true);
    setError("");
    try {
      setPrice(await getFairPrice(variantId, pincode, ownerType, loan));
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "We couldn’t calculate this price. Try again.",
      );
    } finally {
      setLoading(false);
    }
  };
  const fixed = price.lines.filter((line) => line.bucket === "fixed" && line.fairAmount > 0);
  const insurance = price.lines.filter((line) => line.bucket === "range");
  const optional = price.lines.filter((line) => line.bucket === "optional");
  return (
    <>
      <PageHeading
        eyebrow="Fair price calculator"
        title="Know the number before you negotiate."
        description="Choose your car and location. We’ll separate fixed charges from market prices and optional extras."
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/how-we-calculate">
              <CircleHelp className="size-4" />
              How it works
            </Link>
          </Button>
        }
      />
      <div className="grid gap-8 lg:grid-cols-[minmax(280px,360px)_1fr] lg:items-start">
        <section className="space-y-5 rounded-md border border-border bg-card p-5 sm:p-6">
          <div>
            <FieldLabel htmlFor="car-select">Car and variant</FieldLabel>
            <select
              id="car-select"
              value={variantId}
              onChange={(event) => setVariantId(event.target.value)}
              className="h-11 w-full rounded-sm border border-input bg-background px-3 text-sm"
            >
              <option value="">Choose a variant</option>
              {cars.map((car) => (
                <option key={car.id} value={car.id}>
                  {car.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel htmlFor="pincode">Showroom pincode</FieldLabel>
            <Input
              id="pincode"
              inputMode="numeric"
              maxLength={6}
              value={pincode}
              onChange={(event) => setPincode(event.target.value.replace(/\D/g, ""))}
              placeholder="e.g. 500084"
            />
            <p className="mt-1.5 text-[11px] text-muted-foreground">Hyderabad · Telangana</p>
          </div>
          <SegmentedChoice
            label="Buying as"
            value={ownerType}
            onChange={setOwnerType}
            options={[
              { value: "individual", label: "Individual" },
              { value: "company", label: "Company" },
            ]}
          />
          <SegmentedChoice
            label="Payment"
            value={loan ? "loan" : "cash"}
            onChange={(value) => setLoan(value === "loan")}
            options={[
              { value: "cash", label: "Cash", icon: Banknote },
              { value: "loan", label: "Loan", icon: IndianRupee },
            ]}
          />
          {error && (
            <p role="alert" className="rounded-sm bg-danger/10 p-3 text-sm text-danger">
              {error}
            </p>
          )}
          <Button className="w-full" size="lg" onClick={runCalculation} disabled={loading}>
            {loading ? "Calculating…" : "Calculate fair price"}
            <ArrowRight className="size-4" />
          </Button>
        </section>
        <div className="space-y-5">
          <section className="rounded-md bg-primary p-5 text-primary-foreground sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.07em] text-primary-foreground/70">
                  Fair on-road price
                </p>
                <h2 className="mt-2 text-3xl font-bold tabular-nums sm:text-4xl">
                  {shortRupees(price.fairLow)} – {shortRupees(price.fairHigh)}
                </h2>
                <p className="mt-2 text-sm text-primary-foreground/80">
                  {price.variant.name} · Hyderabad, Telangana
                </p>
              </div>
              <span className="flex size-10 items-center justify-center rounded-sm bg-primary-foreground/10">
                <IndianRupee className="size-5" />
              </span>
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-primary-foreground/70">
              <ShieldCheck className="size-3.5" />
              {price.sourceDate}
            </p>
          </section>
          <div className="space-y-5 rounded-md border border-border bg-card p-4 sm:p-6">
            <PriceBucket
              title="FIXED — same at every showroom"
              type="fixed"
              lines={fixed}
              source="Calculated · Telangana transport rules · today"
              onInfo={() => setExpanded(expanded === "fixed" ? null : "fixed")}
            />
            <PriceBucket
              title="FAIR RANGE — shop around"
              type="range"
              lines={insurance}
              source="Hyderabad market estimate · checked today"
              onInfo={() => setExpanded(expanded === "range" ? null : "range")}
            />
            <PriceBucket
              title="OPTIONAL — you can refuse"
              type="optional"
              lines={optional}
              source="Optional dealer add-ons · not required"
              onInfo={() => setExpanded(expanded === "optional" ? null : "optional")}
            />
            {expanded && (
              <div className="rounded-sm bg-muted p-3 text-sm">
                <p className="font-semibold">
                  {expanded === "fixed"
                    ? "Fixed charge"
                    : expanded === "range"
                      ? "Market-rate charge"
                      : "Optional charge"}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {explanationBuckets.find((bucket) => bucket.id === expanded)?.description}
                </p>
                <Link
                  href="/how-we-calculate"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary"
                >
                  View source and verification legend <ArrowRight className="size-3" />
                </Link>
              </div>
            )}
          </div>
          <Button asChild className="w-full sm:w-auto">
            <Link href="/compare">
              <Store className="size-4" />
              Compare showrooms near you
            </Link>
          </Button>
        </div>
      </div>
    </>
  );
}

export function QuoteCheckerScreen() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<"upload" | "review" | "result">("upload");
  const [quote, setQuote] = useState<QuoteUploadResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!busy) return;
    setProgress(0);
    const timer = window.setInterval(() => setProgress((current) => Math.min(current + 1, 3)), 500);
    return () => window.clearInterval(timer);
  }, [busy]);

  const loadQuote = async (file: File) => {
    setBusy(true);
    setError("");
    try {
      const result = await uploadQuote(file);
      setQuote(result);
      setStage("review");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "We couldn’t read this file. Try a clearer photo or PDF.",
      );
    } finally {
      setBusy(false);
    }
  };
  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) void loadQuote(file);
  };
  const sample = () => {
    setQuote(getSampleQuote());
    setStage("review");
    setError("");
  };
  const setLineAmount = (id: string, value: number) =>
    setQuote((current) =>
      current
        ? {
            ...current,
            lines: current.lines.map((line) =>
              line.id === id ? { ...line, dealerAmount: value } : line,
            ),
          }
        : current,
    );
  const dealerTotal = quote?.lines.reduce((sum, line) => sum + line.dealerAmount, 0) ?? 0;
  const fair = quote?.fair;
  const fairRef = fair ? Math.round((fair.fairLow + fair.fairHigh) / 2) : 0;
  const savings = Math.max(dealerTotal - fairRef, 0);
  const negotiateLines =
    quote?.lines.filter((line) => line.dealerAmount > line.fairAmount + 500) ?? [];
  const handleShare = async () => {
    const message = `My FairQuote negotiation notes for ${fair?.variant.name ?? "my car"}: fair on-road price ${indianRupees(fairRef)}. Items to review: ${negotiateLines.map((line) => line.label).join(", ")}.`;
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setError("Copy isn’t available in this browser. You can still use the negotiation pack.");
    }
  };

  return (
    <>
      <PageHeading
        eyebrow="Quote checker"
        title={
          stage === "result"
            ? "You found room to negotiate."
            : stage === "review"
              ? "Check the numbers before we compare."
              : "Let’s check what they quoted."
        }
        description={
          stage === "result"
            ? "Every flagged charge includes a plain-language reason and a calm way to ask about it."
            : "Upload a showroom proforma and see every line next to a fair Hyderabad estimate."
        }
      />
      {stage === "upload" && (
        <section className="mx-auto max-w-3xl">
          <div className="rounded-md border border-dashed border-primary/40 bg-card px-5 py-10 text-center sm:px-10 sm:py-14">
            <div className="mx-auto flex size-14 items-center justify-center rounded-sm bg-accent text-primary">
              <FileUp className="size-7" />
            </div>
            <h2 className="mt-5 text-xl font-bold">Drop your dealer quote here</h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted-foreground">
              A proforma photo or PDF. We’ll prepare the line items for your review before comparing
              them.
            </p>
            <input
              ref={fileInput}
              type="file"
              accept="image/*,.pdf,application/pdf"
              className="sr-only"
              aria-label="Choose dealer quote photo or PDF"
              onChange={onFile}
            />
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Button size="lg" onClick={() => fileInput.current?.click()} disabled={busy}>
                <Upload className="size-4" />
                Choose a quote photo or PDF
              </Button>
              <Button size="lg" variant="outline" onClick={sample}>
                <FileCheck2 className="size-4" />
                Try a sample quote
              </Button>
            </div>
            {busy && (
              <div aria-live="polite" className="mx-auto mt-7 max-w-md text-left">
                <p className="mb-3 text-sm font-semibold">Reading your quote…</p>
                {[
                  "Reading your quote",
                  "Checking against Telangana rules",
                  "Comparing with market rates",
                ].map((step, index) => (
                  <div key={step} className="flex items-center gap-2 py-1.5 text-sm">
                    <span
                      className={`flex size-5 items-center justify-center rounded-full ${progress > index ? "bg-success text-success-foreground" : progress === index ? "bg-accent text-primary" : "bg-muted text-muted-foreground"}`}
                    >
                      {progress > index ? <Check className="size-3" /> : index + 1}
                    </span>
                    <span
                      className={progress >= index ? "text-foreground" : "text-muted-foreground"}
                    >
                      {step}
                      {progress === index && progress < 3 ? "…" : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {error && (
              <p role="alert" className="mt-4 text-sm text-danger">
                {error}
              </p>
            )}
          </div>
          <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
            <LockKeyhole className="mt-0.5 size-4 shrink-0 text-success" />
            Your name and phone number are hidden in this demo quote review. Uploaded files are not
            sent to a real dealer.
          </p>
        </section>
      )}

      {stage === "review" && quote && (
        <section className="mx-auto max-w-4xl">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-border bg-card p-3">
            <div className="flex items-center gap-2 text-sm">
              <FileCheck2 className="size-4 text-success" />
              <span className="font-semibold">{quote.fileName}</span>
              <StatusPill type="verified">Ready to review</StatusPill>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setStage("upload")}>
              <X className="size-4" />
              Replace
            </Button>
          </div>
          <div className="rounded-md border border-border bg-card p-4 sm:p-6">
            <div className="mb-4">
              <h2 className="text-lg font-bold">Review the extracted charges</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Edit any amount that doesn’t match your dealer’s paper.
              </p>
            </div>
            <div className="mb-2 hidden grid-cols-[minmax(0,1fr)_150px] border-b border-border pb-2 text-[11px] font-semibold uppercase text-muted-foreground sm:grid">
              <span>Quote line</span>
              <span className="text-right">Dealer quoted</span>
            </div>
            {quote.lines
              .filter((line) => line.dealerAmount > 0)
              .map((line) => (
                <PriceLineItem
                  key={line.id}
                  line={line}
                  editable
                  onDealerChange={(amount) => setLineAmount(line.id, amount)}
                />
              ))}
            <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
              <span className="font-semibold">Total shown</span>
              <div className="text-right">
                <span className="text-lg font-bold tabular-nums">{indianRupees(dealerTotal)}</span>
                <SourceNote>Dealer proforma · your review</SourceNote>
              </div>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:justify-between">
            <Button variant="outline" onClick={() => setStage("upload")}>
              Back
            </Button>
            <Button
              size="lg"
              onClick={() => {
                setStage("result");
                setExpanded(null);
              }}
            >
              Compare with fair price <ArrowRight className="size-4" />
            </Button>
          </div>
        </section>
      )}

      {stage === "result" && quote && fair && (
        <>
          <div className="mb-5 rounded-md border border-success/30 bg-success/5 p-5 sm:p-6">
            <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-5 text-success" />
                  <p className="text-sm font-semibold text-success">
                    Your quote is above the fair estimate
                  </p>
                </div>
                <p className="mt-3 text-3xl font-bold text-foreground sm:text-4xl">
                  <CountUp value={savings} />
                  <span className="ml-2 text-base font-semibold text-success">to review</span>
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Potential savings by comparing insurance and removing unwanted extras.
                </p>
              </div>
              <div className="flex gap-5 border-t border-border pt-3 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
                <div>
                  <p className="text-[11px] text-muted-foreground">Dealer quote</p>
                  <p className="mt-1 font-bold tabular-nums">{shortRupees(dealerTotal)}</p>
                  <SourceNote>Dealer proforma · reviewed</SourceNote>
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground">Fair estimate</p>
                  <p className="mt-1 font-bold tabular-nums">
                    {shortRupees(fair.fairLow)} – {shortRupees(fair.fairHigh)}
                  </p>
                  <SourceNote>Telangana rules · today</SourceNote>
                </div>
              </div>
            </div>
          </div>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <section className="rounded-md border border-border bg-card p-4 sm:p-6">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase text-muted-foreground">
                    Your quote
                  </p>
                  <h2 className="mt-1 text-lg font-bold">{fair.variant.name}</h2>
                </div>
                <Badge variant="outline" className="shrink-0">
                  Dealer proforma
                </Badge>
              </div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">
                Itemised dealer amount <span className="ml-2 font-normal">· reviewed today</span>
              </p>
              {quote.lines.map((line) => (
                <PriceLineItem
                  key={line.id}
                  line={line}
                  expanded={expanded === line.id}
                  onToggle={() => setExpanded(expanded === line.id ? null : line.id)}
                />
              ))}
              <div className="flex justify-between border-t border-border pt-3 text-sm font-bold">
                <span>Quote total</span>
                <span className="tabular-nums">{indianRupees(dealerTotal)}</span>
              </div>
            </section>
            <section className="rounded-md border border-border bg-card p-4 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase text-muted-foreground">
                    Fair breakdown
                  </p>
                  <h2 className="mt-1 text-lg font-bold">What a fair quote looks like</h2>
                </div>
                <Link href="/how-we-calculate" className="text-xs font-semibold text-primary">
                  Sources
                </Link>
              </div>
              <div className="mb-3 grid grid-cols-[1fr_auto_auto] gap-3 text-[10px] font-semibold uppercase text-muted-foreground">
                <span>Charge</span>
                <span className="text-right">Dealer</span>
                <span className="text-right">Fair</span>
              </div>
              {quote.lines.map((line) => (
                <PriceLineItem
                  key={line.id}
                  line={line}
                  expanded={expanded === line.id}
                  onToggle={() => setExpanded(expanded === line.id ? null : line.id)}
                />
              ))}
              <div className="flex justify-between border-t border-border pt-3 text-sm font-bold">
                <span>Fair on-road range</span>
                <span className="tabular-nums">
                  {shortRupees(fair.fairLow)} – {shortRupees(fair.fairHigh)}
                </span>
              </div>
              <SourceNote>
                Calculated · Telangana rules and Hyderabad market estimate · today
              </SourceNote>
            </section>
          </div>
          <div className="mt-6 flex flex-col gap-3 pb-6 sm:flex-row">
            <Button asChild>
              <Link href="/negotiation-pack">
                <ClipboardCheck className="size-4" />
                Get negotiation pack
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/compare">
                <Store className="size-4" />
                Compare nearby showrooms
              </Link>
            </Button>
            <Button variant="outline" onClick={handleShare}>
              {copied ? <Check className="size-4" /> : <MessageCircle className="size-4" />}
              {copied ? "Copied" : "Copy summary"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setStage("upload");
                setQuote(null);
              }}
            >
              Check another quote
            </Button>
          </div>
          <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 border-t border-border bg-card/95 p-3 backdrop-blur sm:bottom-0 md:hidden">
            <Button asChild className="w-full">
              <Link href="/negotiation-pack">
                <ClipboardCheck className="size-4" />
                Get negotiation pack
              </Link>
            </Button>
          </div>
        </>
      )}
    </>
  );
}

function Confidence({ showroom }: { showroom: Showroom }) {
  if (showroom.confidence === "verified")
    return (
      <StatusPill type="verified">
        <BadgeCheck className="size-3.5" />
        Verified quote · {showroom.verifiedDaysAgo} days ago
      </StatusPill>
    );
  return <StatusPill type="estimated">Estimated from dealer pattern</StatusPill>;
}

function ShowroomCard({
  showroom,
  best,
  expanded,
  onSelect,
}: {
  showroom: Showroom;
  best: boolean;
  expanded: boolean;
  onSelect: () => void;
}) {
  const cheapest = useMemo(() => 1_820_000, []);
  return (
    <article className={`border-b border-border py-5 first:pt-0 last:border-b-0 ${best ? "" : ""}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {best && (
              <StatusPill type="fixed">
                <Sparkles className="size-3.5" />
                Best price nearby
              </StatusPill>
            )}
            <Confidence showroom={showroom} />
          </div>
          <h3 className="mt-2 text-base font-bold">{showroom.name}</h3>
          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3.5" />
            {showroom.area}
            <span aria-hidden="true">·</span>
            {showroom.distanceKm} km
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-xl font-bold tabular-nums">{shortRupees(showroom.effectivePrice)}</p>
          <p
            className={`mt-1 text-xs font-medium ${showroom.effectivePrice > cheapest ? "text-warning-foreground" : "text-success"}`}
          >
            {showroom.effectivePrice > cheapest
              ? `+${indianRupees(showroom.effectivePrice - cheapest)} vs best`
              : "Lowest listed price"}
          </p>
          <SourceNote>
            {showroom.confidence === "verified"
              ? `Verified proforma · ${showroom.verifiedDaysAgo} days ago`
              : "Estimated from recent dealer patterns · today"}
          </SourceNote>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {showroom.chips.map((chip) => (
          <span
            key={chip}
            className={`rounded-sm px-2 py-1 text-[10px] font-medium ${chip.includes("Forced") || chip.includes("+") ? "bg-warning/20 text-warning-foreground" : "bg-muted text-muted-foreground"}`}
          >
            {chip}
          </span>
        ))}
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="mt-3 px-2 text-primary"
        aria-expanded={expanded}
        onClick={onSelect}
      >
        {expanded ? "Hide quote details" : "View quote details"}
        <ChevronDown className={`size-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
      </Button>
      {expanded && (
        <div className="mt-2 grid gap-4 rounded-sm bg-muted/60 p-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase text-muted-foreground">Current quote</p>
            <p className="mt-2 text-sm font-semibold">Effective on-road price</p>
            <p className="mt-1 text-lg font-bold">{indianRupees(showroom.effectivePrice)}</p>
            <SourceNote>
              Quote detail ·{" "}
              {showroom.confidence === "verified"
                ? `verified ${showroom.verifiedDaysAgo} days ago`
                : "estimated today"}
            </SourceNote>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              Recent price history
            </p>
            {showroom.history.map((item) => (
              <div key={item.label} className="mt-2 flex justify-between gap-3 text-xs">
                <span className="text-muted-foreground">{item.label}</span>
                <span className="font-semibold tabular-nums">{indianRupees(item.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

export function CompareScreen() {
  const [variantId, setVariantId] = useState(defaultVariantId);
  const [radius, setRadius] = useState(20);
  const [mode, setMode] = useState<"list" | "map">("list");
  const [selected, setSelected] = useState<string | null>(null);
  const [showroomsData, setShowroomsData] = useState<Showroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void getShowroomComparison(variantId, 17.46, 78.36, radius)
      .then((response) => {
        if (active) setShowroomsData(response.showrooms);
      })
      .catch(() => {
        if (active) setError("Nearby demo quotes could not load. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [variantId, radius]);
  const car = cars.find((item) => item.id === variantId) ?? cars[0];
  return (
    <>
      <PageHeading
        eyebrow="Showroom comparison"
        title="Compare the price, not just the promise."
        description="Browse recent and estimated on-road prices near 500084, Kondapur. Demo showroom quotes are clearly labelled."
      />
      <section className="mb-5 flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-end">
        <div>
          <label
            htmlFor="compare-car"
            className="mb-1.5 block text-xs font-semibold text-muted-foreground"
          >
            CAR VARIANT
          </label>
          <select
            id="compare-car"
            value={variantId}
            onChange={(event) => setVariantId(event.target.value)}
            className="h-10 min-w-[260px] rounded-sm border border-input bg-card px-3 text-sm font-semibold"
          >
            {cars.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="radius"
              className="mb-1.5 block text-xs font-semibold text-muted-foreground"
            >
              DISTANCE
            </label>
            <select
              id="radius"
              value={radius}
              onChange={(event) => setRadius(Number(event.target.value))}
              className="h-10 rounded-sm border border-input bg-card px-3 text-sm"
            >
              {[5, 10, 20].map((distance) => (
                <option key={distance} value={distance}>
                  {distance} km
                </option>
              ))}
            </select>
          </div>
          <div
            className="flex rounded-sm border border-border p-1"
            role="group"
            aria-label="Showroom display"
          >
            <Button
              size="sm"
              variant={mode === "list" ? "secondary" : "ghost"}
              onClick={() => setMode("list")}
              aria-pressed={mode === "list"}
            >
              <Menu className="size-4" />
              List
            </Button>
            <Button
              size="sm"
              variant={mode === "map" ? "secondary" : "ghost"}
              onClick={() => setMode("map")}
              aria-pressed={mode === "map"}
            >
              <Map className="size-4" />
              Map
            </Button>
          </div>
        </div>
      </section>
      <p className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
        <MapPin className="size-4 text-primary" />
        Near Kondapur, Hyderabad <span>·</span>
        <span>{car.name}</span>
      </p>
      {loading && (
        <section role="status" className="space-y-3 py-6">
          {[1, 2, 3].map((item) => (
            <div key={item} className="h-28 animate-pulse rounded-sm bg-muted" />
          ))}
          <p className="text-sm text-muted-foreground">Finding nearby prices…</p>
        </section>
      )}
      {error && (
        <div role="alert" className="rounded-sm bg-danger/10 p-4 text-sm text-danger">
          {error}
          <Button
            variant="outline"
            className="ml-3"
            onClick={() => setRadius((current) => current)}
          >
            Try again
          </Button>
        </div>
      )}
      {!loading && !error && showroomsData.length === 0 && (
        <div className="border border-dashed border-border p-8 text-center">
          <Store className="mx-auto size-8 text-muted-foreground" />
          <h2 className="mt-3 font-semibold">No demo quotes in this radius</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Try widening the distance to see more showrooms.
          </p>
          <Button variant="outline" className="mt-4" onClick={() => setRadius(20)}>
            Show within 20 km
          </Button>
        </div>
      )}
      {!loading && !error && showroomsData.length > 0 && mode === "list" && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_290px]">
          <section className="rounded-md border border-border bg-card p-4 sm:p-6">
            <div className="mb-5 flex items-center justify-between border-b border-border pb-3">
              <h2 className="font-bold">{showroomsData.length} showrooms near you</h2>
              <span className="text-xs text-muted-foreground">Sorted by effective price</span>
            </div>
            {showroomsData.map((showroom, index) => (
              <ShowroomCard
                key={showroom.id}
                showroom={showroom}
                best={index === 0}
                expanded={selected === showroom.id}
                onSelect={() => setSelected(selected === showroom.id ? null : showroom.id)}
              />
            ))}
          </section>
          <aside className="h-fit border-l-2 border-primary pl-4">
            <p className="text-xs font-semibold uppercase text-muted-foreground">Selected car</p>
            <p className="mt-2 font-bold">{car.name}</p>
            <p className="mt-1 text-xs text-muted-foreground">{radius} km around 500084</p>
            <div className="mt-4 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
              Verified proformas are dated; estimates are based on dealer patterns and labelled as
              estimates.
            </div>
            <SourceNote>Showroom quotes · updated today</SourceNote>
            <Link
              href="/how-we-calculate"
              className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary"
            >
              Price sources <ArrowRight className="size-3" />
            </Link>
          </aside>
        </div>
      )}
      {!loading && !error && showroomsData.length > 0 && mode === "map" && (
        <section className="relative min-h-[400px] overflow-hidden rounded-md border border-border bg-accent/50 p-5">
          <div className="absolute inset-0 opacity-70" aria-hidden="true">
            <div className="absolute inset-0 bg-[linear-gradient(33deg,transparent_46%,var(--color-background)_47%,var(--color-background)_49%,transparent_50%),linear-gradient(115deg,transparent_44%,var(--color-background)_45%,var(--color-background)_47%,transparent_48%)] bg-[length:130px_100px]" />
          </div>
          <div className="relative z-10 flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground">Showroom map</p>
              <h2 className="mt-1 font-bold">Hyderabad · {radius} km</h2>
            </div>
            <Button variant="outline" size="sm" onClick={() => setMode("list")}>
              <Menu className="size-4" />
              Show list
            </Button>
          </div>
          <div className="relative z-10 mx-auto mt-10 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-3">
            {showroomsData.map((showroom, index) => (
              <button
                key={showroom.id}
                className="rounded-sm border border-border bg-card p-3 text-left shadow-sm transition hover:border-primary"
                onClick={() => {
                  setMode("list");
                  setSelected(showroom.id);
                }}
              >
                <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  <MapPin className="size-4" />
                </span>
                <span className="mt-2 block truncate text-xs font-semibold">{showroom.name}</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {showroom.distanceKm} km · {shortRupees(showroom.effectivePrice)}
                </span>
                {index === 0 && (
                  <span className="mt-2 block text-[10px] font-semibold text-success">
                    Best nearby price
                  </span>
                )}
              </button>
            ))}
          </div>
          <p className="relative z-10 mt-5 text-center text-[11px] text-muted-foreground">
            Illustrative map layout · select a showroom to see quote details
          </p>
        </section>
      )}
      <div className="mt-6 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
        <CircleHelp className="mt-0.5 size-4 shrink-0" />
        Prices are estimates and verified proformas are sample data for this demo. Confirm the final
        itemised proforma with each showroom.
      </div>
    </>
  );
}

export function NegotiationPackScreen() {
  const quote = getSampleQuote();
  const best = 1_820_000;
  const outsideInsurance = 39_500;
  const script = [
    `I’m comparing the same ${quote.fair.variant.name} across a few Hyderabad showrooms.`,
    "Could you share an itemised proforma with statutory charges separated?",
    "I have a lower outside insurance quote for equivalent zero-depreciation cover.",
    "Please remove the handling fee and any accessories I haven’t selected.",
    "If you can match this fair on-road range, I’m ready to discuss booking.",
  ];
  const [notice, setNotice] = useState("");
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`FairQuote negotiation notes\n${quote.fair.variant.name}\nFair on-road: ${shortRupees(quote.fair.fairLow)} – ${shortRupees(quote.fair.fairHigh)}\nBest nearby demo quote: ${indianRupees(best)}\nOutside insurance sample: ${indianRupees(outsideInsurance)}\n\n${script.join("\n")}`)}`;
  const download = () => {
    window.print();
  };
  const copyScript = async () => {
    try {
      await navigator.clipboard.writeText(script.join("\n"));
      setNotice("Negotiation script copied.");
    } catch {
      setNotice("Copy isn’t available in this browser. Select the script text to copy it.");
    }
  };
  return (
    <>
      <PageHeading
        eyebrow="Your negotiation pack"
        title="A calm, clear plan for the showroom."
        description="A shareable summary you can check on your phone or print before you go."
        action={
          <Button variant="outline" onClick={download}>
            <FileCheck2 className="size-4" />
            Download PDF
          </Button>
        }
      />
      <div className="mx-auto max-w-3xl print:max-w-full">
        <section className="rounded-md border border-border bg-card p-5 sm:p-8">
          <div className="flex items-start justify-between gap-3 border-b border-border pb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.07em] text-primary">
                FairQuote · Hyderabad
              </p>
              <h2 className="mt-2 text-xl font-bold">{quote.fair.variant.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">500084 · Individual · Loan</p>
            </div>
            <span className="flex size-10 items-center justify-center rounded-sm bg-accent text-primary">
              <CarFront className="size-5" />
            </span>
          </div>
          <div className="grid gap-5 border-b border-border py-6 sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground">Fair on-road range</p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {shortRupees(quote.fair.fairLow)}–{shortRupees(quote.fair.fairHigh)}
              </p>
              <SourceNote>Calculated · Telangana rules · today</SourceNote>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Best nearby demo quote</p>
              <p className="mt-1 text-lg font-bold tabular-nums">{indianRupees(best)}</p>
              <SourceNote>Sri Venkateshwara Motors · 4 days ago</SourceNote>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Outside insurance sample</p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {indianRupees(outsideInsurance)}
              </p>
              <SourceNote>Illustrative · compare equivalent cover</SourceNote>
            </div>
          </div>
          <div className="grid gap-6 py-6 sm:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="text-xs font-semibold uppercase text-danger">Ask to remove or review</p>
              <ul className="mt-3 space-y-2">
                {quote.lines
                  .filter((line) => ["accessories", "handling"].includes(line.id))
                  .map((line) => (
                    <li key={line.id} className="flex items-start gap-2 text-sm">
                      <Minus className="mt-0.5 size-4 shrink-0 text-danger" />
                      <span>
                        {line.label}{" "}
                        <span className="font-semibold">{indianRupees(line.dealerAmount)}</span>
                      </span>
                    </li>
                  ))}
                <li className="flex items-start gap-2 text-sm">
                  <ArrowDownRight className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
                  <span>
                    Compare dealer insurance{" "}
                    <span className="font-semibold">
                      {indianRupees(
                        quote.lines.find((line) => line.id === "insurance")?.dealerAmount ?? 0,
                      )}
                    </span>
                  </span>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-primary">What to say</p>
              <ol className="mt-3 space-y-3">
                {script.map((line, index) => (
                  <li key={line} className="flex gap-3 text-sm leading-5">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold">
                      {index + 1}
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
          <div className="border-t border-border pt-4">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="size-4 text-success" />
              FairQuote demo estimates · Confirm the current dealer proforma before booking.
            </p>
          </div>
        </section>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Button onClick={download}>
            <FileCheck2 className="size-4" />
            Print or save as PDF
          </Button>
          <Button asChild variant="outline">
            <a href={whatsappUrl} target="_blank" rel="noreferrer">
              <MessageCircle className="size-4" />
              Share on WhatsApp
            </a>
          </Button>
          <Button variant="ghost" onClick={copyScript}>
            <ClipboardCheck className="size-4" />
            Copy script
          </Button>
        </div>
        {notice && (
          <p role="status" className="mt-3 text-sm text-success">
            {notice}
          </p>
        )}
      </div>
    </>
  );
}

export function ProfileScreen() {
  const [phone, setPhone] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [notice, setNotice] = useState("");
  const requestOtp = () => {
    if (phone.replace(/\D/g, "").length !== 10) {
      setNotice("Enter a 10-digit Indian mobile number.");
      return;
    }
    setOtpRequested(true);
    setNotice("Demo OTP is ready. Enter any 6 digits to preview your profile.");
  };
  return (
    <>
      <PageHeading
        eyebrow="Your FairQuote profile"
        title="Your research stays yours."
        description="Keep track of quote checks and help the next buyer understand local prices."
      />
      {!signedIn && (
        <section className="mx-auto max-w-lg rounded-md border border-border bg-card p-5 sm:p-7">
          <div className="flex size-11 items-center justify-center rounded-sm bg-accent text-primary">
            <Phone className="size-5" />
          </div>
          <h2 className="mt-4 text-lg font-bold">Sign in with your phone</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            A demo sign-in for your contributions and saved quote checks.
          </p>
          <div className="mt-5">
            <FieldLabel htmlFor="phone">Mobile number</FieldLabel>
            <div className="flex gap-2">
              <span className="flex h-10 items-center rounded-sm border border-input bg-muted px-3 text-sm">
                +91
              </span>
              <Input
                id="phone"
                inputMode="tel"
                maxLength={10}
                placeholder="10-digit mobile number"
                value={phone}
                onChange={(event) => setPhone(event.target.value.replace(/\D/g, ""))}
              />
            </div>
          </div>
          {otpRequested && (
            <div className="mt-4">
              <FieldLabel htmlFor="otp">6-digit demo OTP</FieldLabel>
              <Input
                id="otp"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter any 6 digits"
                onChange={(event) => {
                  if (event.target.value.replace(/\D/g, "").length === 6)
                    setNotice("Ready to sign in.");
                }}
              />
            </div>
          )}
          <Button
            className="mt-4 w-full"
            onClick={() => (otpRequested ? setSignedIn(true) : requestOtp())}
          >
            {otpRequested ? "Continue with demo OTP" : "Send demo OTP"}
            <ArrowRight className="size-4" />
          </Button>
          {notice && (
            <p role="status" className="mt-3 text-xs text-muted-foreground">
              {notice}
            </p>
          )}
          <p className="mt-4 flex gap-2 text-xs leading-5 text-muted-foreground">
            <LockKeyhole className="mt-0.5 size-4 shrink-0 text-success" />
            No spam calls. Your number is never shared with dealers in this demo.
          </p>
        </section>
      )}
      {signedIn && (
        <div className="mx-auto max-w-3xl">
          <section className="flex items-center gap-4 border-b border-border pb-5">
            <span className="flex size-12 items-center justify-center rounded-full bg-accent text-primary">
              <Phone className="size-5" />
            </span>
            <div>
              <p className="font-semibold">+91 {phone}</p>
              <p className="mt-1 text-xs text-muted-foreground">Demo profile · signed in</p>
            </div>
            <Button variant="ghost" className="ml-auto" onClick={() => setSignedIn(false)}>
              Sign out
            </Button>
          </section>
          <section className="py-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold">Your contributions</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Quote checks and community points
                </p>
              </div>
              <Badge variant="secondary">120 points</Badge>
            </div>
            <article className="mt-4 flex flex-col justify-between gap-3 border-y border-border py-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <span className="flex size-9 items-center justify-center rounded-sm bg-accent text-primary">
                  <FileCheck2 className="size-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Mahindra Thar LX 4WD AT · sample quote</p>
                  <p className="mt-1 text-xs text-muted-foreground">Uploaded today · Hyderabad</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <StatusPill type="verified">Verified demo</StatusPill>
                <span className="text-xs font-semibold text-success">+120 points</span>
              </div>
            </article>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="border-l-2 border-success pl-4">
                <p className="text-sm font-semibold">Unlocked: Price history</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Your contribution helps show how local prices change over time.
                </p>
              </div>
              <div className="border-l-2 border-primary pl-4">
                <p className="text-sm font-semibold">Demo contribution status</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Sample data · not uploaded to a live service.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}
      <section className="mx-auto mt-8 max-w-3xl border-t border-border py-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold">Bought your car?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Upload your final invoice and help the next buyer.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() =>
              setNotice("Invoice contributions are in demo mode. No file has been uploaded.")
            }
          >
            <Upload className="size-4" />
            Contribute an invoice
          </Button>
        </div>
        {notice.includes("demo mode") && (
          <p role="status" className="mt-3 text-xs text-muted-foreground">
            {notice}
          </p>
        )}
      </section>
    </>
  );
}

export function HowWeCalculateScreen() {
  return (
    <>
      <PageHeading
        eyebrow="How we calculate"
        title="Three buckets. No mystery charges."
        description="We separate published rules from market prices and dealer extras so you can decide with a clear picture."
        action={
          <Button asChild variant="outline">
            <Link href="/calculator">
              <IndianRupee className="size-4" />
              Try the calculator
            </Link>
          </Button>
        }
      />
      <div className="mx-auto max-w-4xl">
        <section className="grid gap-0 border-y border-border sm:grid-cols-3">
          {explanationBuckets.map((bucket, index) => {
            const icon =
              index === 0 ? (
                <ShieldCheck className="size-5" />
              ) : index === 1 ? (
                <Gauge className="size-5" />
              ) : (
                <X className="size-5" />
              );
            const tone =
              index === 0
                ? "text-success bg-success/10"
                : index === 1
                  ? "text-warning-foreground bg-warning/20"
                  : "text-danger bg-danger/10";
            return (
              <article
                key={bucket.id}
                className={`py-6 sm:px-5 ${index < 2 ? "border-b border-border sm:border-b-0 sm:border-r" : ""} ${index > 0 ? "sm:pl-5" : "sm:pl-0"}`}
              >
                <span className={`flex size-10 items-center justify-center rounded-sm ${tone}`}>
                  {icon}
                </span>
                <h2 className="mt-4 text-base font-bold">{bucket.title}</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{bucket.description}</p>
                <SourceNote>{bucket.source}</SourceNote>
              </article>
            );
          })}
        </section>
        <section className="grid gap-7 border-b border-border py-8 md:grid-cols-[1fr_0.8fr]">
          <div>
            <h2 className="text-lg font-bold">What the labels mean</h2>
            <div className="mt-4 space-y-4">
              <div className="flex gap-3">
                <StatusPill type="verified">
                  <BadgeCheck className="size-3.5" />
                  Verified quote
                </StatusPill>
                <p className="text-sm leading-5 text-muted-foreground">
                  Shared proforma amount with a visible date. Not a guarantee of today’s final
                  price.
                </p>
              </div>
              <div className="flex gap-3">
                <StatusPill type="estimated">Estimate</StatusPill>
                <p className="text-sm leading-5 text-muted-foreground">
                  A local estimate based on dealer patterns. Always labelled; never presented as a
                  confirmed quote.
                </p>
              </div>
              <div className="flex gap-3">
                <StatusPill type="fixed">Calculated</StatusPill>
                <p className="text-sm leading-5 text-muted-foreground">
                  An amount computed from the selected vehicle, financing choice, and Telangana
                  rules.
                </p>
              </div>
            </div>
          </div>
          <aside className="border-l-2 border-primary pl-4">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <BookOpen className="size-4 text-primary" />
              Source guide
            </h2>
            <ul className="mt-3 space-y-3 text-sm leading-5 text-muted-foreground">
              <li>
                <span className="font-semibold text-foreground">Ex-showroom:</span> manufacturer
                price list.
              </li>
              <li>
                <span className="font-semibold text-foreground">Road tax & registration:</span>{" "}
                Telangana Transport Department; demo calculations may be approximate.
              </li>
              <li>
                <span className="font-semibold text-foreground">TCS:</span> Income Tax Department
                rules for eligible vehicle purchases.
              </li>
              <li>
                <span className="font-semibold text-foreground">Insurance:</span> indicative
                Hyderabad market range; exact cover varies by insurer and add-ons.
              </li>
              <li>
                <span className="font-semibold text-foreground">Handling & add-ons:</span> buyer
                guidance; confirm legal requirements and request an itemised invoice.
              </li>
            </ul>
          </aside>
        </section>
        <section className="flex flex-col items-start justify-between gap-4 py-7 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-bold">Your quote, explained line by line.</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Check a proforma before you visit the showroom.
            </p>
          </div>
          <Button asChild>
            <Link href="/quote-checker">
              <FileCheck2 className="size-4" />
              Check a quote
            </Link>
          </Button>
        </section>
      </div>
    </>
  );
}
