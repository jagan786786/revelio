import { ArrowRight, FileCheck2, IndianRupee, Store, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { Carousel } from "@/components/shared/carousel";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { cn } from "@/lib/utils";

type Slide = {
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  href: string;
  icon: LucideIcon;
  tone: string;
};

const slides: Slide[] = [
  {
    eyebrow: "Fair price",
    title: "Know the number before the showroom gives you theirs.",
    body: "Road tax, registration and TCS for your pincode, plus a fair range for insurance.",
    cta: "Price a car",
    href: routes.calculator,
    icon: IndianRupee,
    tone: "from-ink via-[oklch(0.33_0.11_262)] to-primary",
  },
  {
    eyebrow: "Quote audit",
    title: "Got a proforma? See every line that’s above fair.",
    body: "Each charge marked must pay, shop around or refuse, with the total you can save.",
    cta: "Audit a quote",
    href: routes.quoteChecker,
    icon: FileCheck2,
    tone: "from-[oklch(0.3_0.07_200)] via-[oklch(0.38_0.09_180)] to-success",
  },
  {
    eyebrow: "Showrooms",
    title: "Same car, different showroom, different total.",
    body: "Dealers near you ranked by effective price, verified quotes labelled apart from estimates.",
    cta: "Compare showrooms",
    href: routes.compare,
    icon: Store,
    tone: "from-[oklch(0.3_0.06_300)] via-[oklch(0.36_0.1_285)] to-[oklch(0.5_0.17_275)]",
  },
];

function PromoSlide({ slide }: { slide: Slide }) {
  const Icon = slide.icon;
  return (
    <div
      className={cn(
        "relative flex h-full min-h-[11.5rem] overflow-hidden rounded-2xl bg-gradient-to-br px-6 py-6 text-white @2xl:px-16 @2xl:py-7",
        slide.tone,
      )}
    >
      <Icon
        aria-hidden
        className="pointer-events-none absolute -bottom-8 -right-6 size-48 text-white/[0.08] @2xl:right-10 @2xl:size-60"
        strokeWidth={1.5}
      />
      <div className="relative max-w-xl">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-white/70">
          {slide.eyebrow}
        </p>
        <h2 className="font-display mt-2 text-balance text-xl leading-tight @sm:text-2xl @2xl:text-3xl">
          {slide.title}
        </h2>
        <p className="mt-2 text-sm leading-6 text-white/80 @2xl:text-base">{slide.body}</p>
        <Button asChild variant="secondary" className="mt-5 shadow-md">
          <Link href={slide.href}>
            {slide.cta}
            <ArrowRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}

/** The dashboard's banner: the three tools, one at a time, advancing on its own. */
export function PromoCarousel() {
  return (
    <Carousel
      label="What you can do"
      autoplayMs={6000}
      slides={slides.map((slide) => (
        <PromoSlide key={slide.eyebrow} slide={slide} />
      ))}
    />
  );
}
