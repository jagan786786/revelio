import { Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { routes } from "@/config/navigation";

const link = "font-semibold text-primary underline-offset-4 hover:underline";

const QUESTIONS: { question: string; answer: ReactNode }[] = [
  {
    question: "Does FairQuote sell cars?",
    answer:
      "No. You buy from the showroom, and you pay the showroom. We show you what the car should cost and who near you asks less.",
  },
  {
    question: "What does it cost me?",
    answer:
      "Nothing. Looking at prices, checking a quote and asking showrooms are free for buyers.",
  },
  {
    question: "How do you know the fair price?",
    answer: (
      <>
        We add your state’s road tax and fees to the maker’s price, and a usual range for insurance.
        Every rate is on{" "}
        <Link href={routes.howWeCalculate} className={link}>
          How we calculate
        </Link>
        .
      </>
    ),
  },
  {
    question: "Will showrooms start ringing me?",
    answer:
      "Only one you contact, book a test drive with, or whose offer you choose. When you ask for private offers, the showrooms see the car and your pincode, not your name or number.",
  },
  {
    question: "Is this the price I will pay?",
    answer:
      "It is what is fair today. The showroom’s final proforma decides, so check it line by line with us before you pay.",
  },
  {
    question: "Can I book a test drive here?",
    answer: (
      <>
        Yes, where a showroom has opened times for it. Choose the car and a time under{" "}
        <Link href={routes.testDrives} className={link}>
          Test drives
        </Link>
        .
      </>
    ),
  },
];

/** What somebody wants to know before trusting a price from us. */
export function Questions() {
  return (
    <section
      aria-labelledby="questions"
      className="grid gap-x-14 gap-y-6 py-16 sm:py-20 lg:grid-cols-[1fr_1.9fr] [&>*]:min-w-0"
    >
      <h2
        id="questions"
        className="font-display text-balance text-[1.9rem] leading-[1.08] sm:text-[2.6rem]"
      >
        Before you ask
      </h2>
      <div className="border-t-2 border-ink">
        {QUESTIONS.map(({ question, answer }) => (
          <details key={question} className="group border-b">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-5 py-3 text-lg font-bold hover:text-primary focus-visible:outline-offset-[-2px] [&::-webkit-details-marker]:hidden">
              {question}
              <Plus
                className="size-6 shrink-0 transition-transform group-open:rotate-45 motion-reduce:transition-none"
                aria-hidden
              />
            </summary>
            <p className="max-w-[62ch] pb-5 text-muted-foreground">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
