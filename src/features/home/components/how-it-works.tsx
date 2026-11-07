const steps = [
  { title: "Upload your quote", detail: "A photo or PDF of the dealer’s proforma is enough." },
  { title: "See every charge", detail: "Each line is marked fixed, market rate, or optional." },
  { title: "Walk in prepared", detail: "Take a calm, specific script to the showroom." },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how-it-works" className="py-14">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        From quote to confident buyer
      </p>
      <h2 id="how-it-works" className="mt-2 text-2xl font-bold tracking-tight">
        Three steps. Every charge explained.
      </h2>
      <ol className="mt-8 grid gap-6 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.title} className="relative rounded-xl border bg-card p-5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-sm font-bold text-primary">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3 className="mt-4 font-semibold">{step.title}</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{step.detail}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
