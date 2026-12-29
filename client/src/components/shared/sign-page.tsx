import type { ReactNode } from "react";

/** A whole page with one thing to say, on a road sign: a wrong address, or a page that broke. */
export function SignPage({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  /** What to do now. */
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-14 sm:py-20">
      <div className="w-full max-w-2xl rounded-3xl bg-sign p-2.5 text-white shadow-[0_24px_50px_-24px_rgba(16,34,61,0.6)] sm:p-3">
        <div className="rounded-2xl border-[3px] border-white/90 px-6 py-10 sm:px-12 sm:py-14">
          <h1 className="font-display text-balance text-[2rem] leading-[1.06] sm:text-[3rem]">
            {title}
          </h1>
          <p className="mt-3 max-w-[46ch] text-white/90 sm:text-lg">{text}</p>
          <div className="mt-7 flex flex-wrap gap-3">{children}</div>
        </div>
      </div>
    </div>
  );
}

const BUTTON =
  "inline-flex h-12 cursor-pointer items-center rounded-md border-2 border-white px-6 font-bold focus-visible:outline-white";
export const SIGN_BUTTON = {
  main: `${BUTTON} bg-white text-ink hover:bg-white/90`,
  other: `${BUTTON} text-white hover:bg-white/15`,
};
