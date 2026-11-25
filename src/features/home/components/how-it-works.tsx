const steps = [
  { title: "Upload the proforma", detail: "A photo or PDF of the dealer’s quote is enough." },
  {
    title: "Check every line",
    detail: "We sort each charge into must pay, shop around, or refuse.",
  },
  {
    title: "Walk in with a plan",
    detail: "Take a short, calm script and the fair total to the showroom.",
  },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how-it-works" className="render-lazy border-t border-ink/15 py-16">
      <h2 id="how-it-works" className="font-display text-3xl leading-tight sm:text-4xl">
        How it works
      </h2>
      <ol className="mt-10 grid gap-10 sm:grid-cols-3 sm:gap-8">
        {steps.map((step, index) => (
          <li key={step.title} className="border-t-2 border-ink pt-5">
            <span className="font-display text-5xl leading-none text-primary">{index + 1}</span>
            <h3 className="mt-5 text-lg font-bold">{step.title}</h3>
            <p className="mt-2 leading-7 text-muted-foreground">{step.detail}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
