import { FairMark, Struck } from "@/components/shared/pen-marks";

/** A dealer's quote after we went over it with a pen. Made up, and says so. */
export function ExampleQuote() {
  return (
    <div className="paper mx-1 border text-foreground p-6 sm:-rotate-[1.2deg] sm:p-7">
      <p className="border-b-2 border-ink pb-3 font-bold">An example quote</p>
      <dl>
        <div className="flex justify-between gap-4 border-b py-3">
          <dt>Road tax</dt>
          <dd className="tabular-nums">
            <FairMark>₹1,97,226</FairMark>
          </dd>
        </div>
        <div className="flex justify-between gap-4 border-b py-3">
          <dt>Handling charges</dt>
          <dd className="tabular-nums">
            <Struck>₹12,000</Struck>
          </dd>
        </div>
        <div className="flex justify-between gap-4 py-3">
          <dt>Accessories pack</dt>
          <dd className="tabular-nums">
            <Struck>₹25,000</Struck>
          </dd>
        </div>
      </dl>
      <p className="text-right font-hand text-xl text-danger sm:text-2xl">
        You can say no to ₹37,000
      </p>
    </div>
  );
}
