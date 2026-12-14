import { ArrowRight, Check, Route } from "lucide-react";
import Link from "next/link";

import { SectionCard } from "@/components/shared/section-card";
import { cn } from "@/lib/utils";
import type { JourneyStep } from "@/features/dashboard/lib/journey";

export function JourneyCard({ steps }: { steps: JourneyStep[] }) {
  const doneCount = steps.filter((step) => step.status === "done").length;

  return (
    <SectionCard
      id="buying-plan"
      icon={Route}
      title="Your buying plan"
      description="Four steps to a fair deal."
      aside={
        <p className="text-sm font-semibold tabular-nums text-muted-foreground">
          {doneCount} of {steps.length} done
        </p>
      }
    >
      <div
        className="h-1.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Buying plan progress"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={doneCount}
      >
        <div
          className="h-full rounded-full bg-success transition-[width]"
          style={{ width: `${String((doneCount / steps.length) * 100)}%` }}
        />
      </div>
      <ol className="mt-4 space-y-1">
        {steps.map((step, index) => (
          <li key={step.id}>
            <Link
              href={step.href}
              className={cn(
                "group flex items-start gap-3 rounded-lg p-3 transition-colors hover:bg-muted",
                step.status === "next" && "bg-accent hover:bg-accent",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                  step.status === "done" && "border-success bg-success text-success-foreground",
                  step.status === "next" && "border-primary bg-primary text-primary-foreground",
                  step.status === "todo" && "text-muted-foreground",
                )}
              >
                {step.status === "done" ? <Check className="size-3.5" aria-hidden /> : index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block text-sm font-semibold",
                    step.status === "done" && "text-muted-foreground line-through",
                  )}
                >
                  {step.title}
                  <span className="sr-only">
                    {step.status === "done" ? " (done)" : step.status === "next" ? " (next)" : ""}
                  </span>
                </span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{step.detail}</span>
              </span>
              {step.status === "next" && (
                <ArrowRight className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
              )}
            </Link>
          </li>
        ))}
      </ol>
    </SectionCard>
  );
}
