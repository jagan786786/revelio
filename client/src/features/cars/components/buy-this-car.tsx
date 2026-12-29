"use client";

import {
  CalendarClock,
  ChevronRight,
  MessagesSquare,
  Store,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { formatCarPrice, formatRupees } from "@/lib/format";
import { purchaseHref } from "@/lib/purchase-link";
import type { CarOnSale } from "@/services/fairquote";
import type { CarPageState } from "../hooks/use-car-page";
import { priceOf } from "../lib/cars";

/** What there is to say about who sells it, before the list itself. */
function saySellers({ sellers, showrooms, near }: CarPageState): string {
  const { length } = showrooms;
  if (length > 0) {
    const whole = showrooms.filter(({ complete }) => complete).map(({ price }) => price);
    const from = whole.length > 0 ? `, from ${formatRupees(Math.min(...whole))}` : "";
    return `${String(length)} ${length === 1 ? "showroom has" : "showrooms have"} a price${from}.`;
  }
  if (sellers === "ready" && near && near.count > 0)
    return `${String(near.count)} near you. Ring them, or go there.`;
  return "Ring them, or go there.";
}

/**
 * "Buy this car": the ways to go on from here, since the car itself is bought and paid at a showroom.
 * On a phone the button comes back at the bottom of the window when this one has scrolled away.
 */
export function BuyThisCar({ state, car }: { state: CarPageState; car: CarOnSale }) {
  const { variant } = car;
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const [here, footer] = [button.current, document.querySelector("footer")];
    if (!here) return;
    const inView = new Set<Element>();
    // Not over the footer either: its last lines would stay behind the bar.
    const seen = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) inView.add(target);
        else inView.delete(target);
      }
      setAway(inView.size === 0);
    });
    for (const one of [here, footer]) if (one) seen.observe(one);
    return () => seen.disconnect();
  }, []);
  const open = () => dialog.current?.showModal();
  const close = () => dialog.current?.close();

  return (
    <>
      <Button ref={button} className="h-14 px-8 text-lg font-bold" onClick={open}>
        Buy this car
      </Button>

      {away &&
        // In the body: the coloured band around the button cuts off what stands outside it.
        createPortal(
          <aside
            aria-label="Buy this car"
            className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-4 border-t bg-card px-4 py-2.5 shadow-[0_-8px_20px_-12px_rgba(16,34,61,0.3)] md:hidden print:hidden"
          >
            <p className="min-w-0 leading-tight">
              <span className="block truncate text-sm text-muted-foreground">
                {variant.model} {variant.variant}
              </span>
              <span className="font-display text-lg tabular-nums">
                {formatCarPrice(priceOf(car))}
              </span>
            </p>
            <Button className="h-12 px-6 text-base font-bold" onClick={open}>
              Buy this car
            </Button>
          </aside>,
          document.body,
        )}

      <dialog
        ref={dialog}
        aria-labelledby="buy-title"
        // A press beside the panel closes it.
        onClick={(event) => event.target === event.currentTarget && close()}
        className="m-auto w-full max-w-xl rounded-2xl bg-card p-0 text-foreground backdrop:bg-ink/60 max-sm:mb-0 max-sm:max-w-none max-sm:rounded-b-none"
      >
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <h2 id="buy-title" className="font-display text-2xl leading-tight">
              How do you want to buy the {variant.model}?
            </h2>
            <button
              type="button"
              aria-label="Close"
              onClick={close}
              className="-mr-2 -mt-1.5 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-muted"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <ul className="mt-4 divide-y border-y">
            <Way
              icon={MessagesSquare}
              title="Get the best price"
              text="Ask up to five showrooms at once. They don’t see each other’s offers, or who you are."
              href={purchaseHref(routes.quoteRequests, state.purchase)}
            />
            <Way
              icon={Store}
              title="Contact a showroom"
              text={saySellers(state)}
              href={
                state.showrooms.length > 0
                  ? "#showrooms"
                  : state.link(`${routes.showrooms}?brand=${encodeURIComponent(variant.brand)}`)
              }
              onClick={close}
            />
            <Way
              icon={CalendarClock}
              title="Book a test drive"
              text="Choose a time at a showroom near you."
              href={purchaseHref(routes.testDrives, state.purchase)}
            />
          </ul>
          <p className="mt-4 text-sm text-muted-foreground">
            You pay the showroom, not us. Take the fair price with you.
          </p>
        </div>
      </dialog>
    </>
  );
}

function Way({
  icon: Icon,
  title,
  text,
  href,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  href: string;
  onClick?: () => void;
}) {
  return (
    <li>
      <Link
        href={href}
        onClick={onClick}
        className="group flex items-center gap-4 py-4 focus-visible:outline-offset-[-2px]"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Icon className="size-6" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold leading-snug group-hover:text-primary">
            {title}
          </span>
          <span className="block text-sm text-muted-foreground">{text}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
