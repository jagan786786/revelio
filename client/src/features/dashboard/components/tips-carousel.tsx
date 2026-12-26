import {
  BadgeCheck,
  FileText,
  Package,
  Receipt,
  ShieldCheck,
  Truck,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import { Carousel } from "@/components/shared/carousel";

type Tip = { title: string; body: string; icon: LucideIcon; tone: string };

const tips: Tip[] = [
  {
    title: "Ask for an itemised proforma",
    body: "One “on-road” figure hides what’s negotiable. Ask for every charge on its own line.",
    icon: FileText,
    tone: "bg-accent text-primary",
  },
  {
    title: "Match the ex-showroom price",
    body: "It should equal the manufacturer’s price for your exact variant and colour.",
    icon: BadgeCheck,
    tone: "bg-success-soft text-success",
  },
  {
    title: "Quote insurance outside",
    body: "Get the same cover and add-ons from another insurer. The showroom’s is often dearer.",
    icon: ShieldCheck,
    tone: "bg-warning-soft text-warning",
  },
  {
    title: "Question handling fees",
    body: "Handling and logistics charges aren’t statutory. You can ask for them to be removed.",
    icon: Truck,
    tone: "bg-danger-soft text-danger",
  },
  {
    title: "Accessories are optional",
    body: "Bundled packs aren’t required to register the car. Buy only what you want.",
    icon: Package,
    tone: "bg-danger-soft text-danger",
  },
  {
    title: "Compare extended warranty",
    body: "It’s an add-on. Check its price and terms against the manufacturer’s own plan.",
    icon: Wrench,
    tone: "bg-warning-soft text-warning",
  },
  {
    title: "TCS comes back to you",
    body: "The TCS charged on cars over ₹10 lakh counts against your income tax for the year.",
    icon: Receipt,
    tone: "bg-success-soft text-success",
  },
];

function TipCard({ tip, number }: { tip: Tip; number: number }) {
  const Icon = tip.icon;
  return (
    <article className="flex h-full flex-col rounded-xl border bg-card p-5 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-center justify-between">
        <span className={`flex size-10 items-center justify-center rounded-lg ${tip.tone}`}>
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="font-display text-2xl text-border">{String(number).padStart(2, "0")}</span>
      </div>
      <h3 className="mt-4 font-bold">{tip.title}</h3>
      <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{tip.body}</p>
    </article>
  );
}

export function TipsCarousel() {
  return (
    <Carousel
      label="Before you sign"
      controls="header"
      header={
        <>
          <h2 className="text-lg font-bold">Before you sign</h2>
          <p className="text-sm text-muted-foreground">Seven checks that save buyers money.</p>
        </>
      }
      slideClassName="w-[82%] @lg:w-[calc(50%-0.5rem)] @3xl:w-[calc((100%-2rem)/3)]"
      slides={tips.map((tip, tipIndex) => (
        <TipCard key={tip.title} tip={tip} number={tipIndex + 1} />
      ))}
    />
  );
}
