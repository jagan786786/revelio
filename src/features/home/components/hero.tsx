import { IndianRupee, LockKeyhole, ShieldCheck, Upload } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import heroCar from "../hero-car.jpg";

export function Hero() {
  return (
    <section className="relative isolate flex min-h-[420px] overflow-hidden rounded-2xl bg-primary sm:min-h-[480px]">
      <Image
        src={heroCar}
        alt="An SUV parked outside a Hyderabad showroom"
        fill
        priority
        sizes="(min-width: 1280px) 1216px, 100vw"
        placeholder="blur"
        className="-z-20 object-cover"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-primary via-primary/85 to-primary/40" />
      <div className="flex w-full flex-col justify-center px-6 py-12 text-primary-foreground sm:px-12 lg:max-w-[720px] lg:px-16">
        <span className="mb-5 inline-flex w-fit items-center gap-2 rounded-full border border-primary-foreground/25 bg-primary-foreground/5 px-3 py-1.5 text-xs font-medium">
          <ShieldCheck className="size-4" aria-hidden />A clearer way to buy your first car
        </span>
        <h1 className="text-balance text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
          Is your car quote fair? Find out in 30 seconds.
        </h1>
        <p className="mt-4 max-w-xl text-pretty text-base leading-7 text-primary-foreground/85 sm:text-lg">
          See what you must pay by law, what’s negotiable, and what you can refuse — showroom by
          showroom.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg" variant="secondary" className="h-12">
            <Link href={routes.quoteChecker}>
              <Upload />
              Upload a dealer quote
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="h-12 border-primary-foreground/40 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
          >
            <Link href={routes.calculator}>
              <IndianRupee />
              Calculate fair price
            </Link>
          </Button>
        </div>
        <p className="mt-6 flex items-center gap-2 text-xs text-primary-foreground/75">
          <LockKeyhole className="size-3.5" aria-hidden />
          No spam calls. We never sell your number to dealers.
        </p>
      </div>
    </section>
  );
}
