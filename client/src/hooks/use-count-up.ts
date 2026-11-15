"use client";

import { useEffect, useState } from "react";

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Eases a number from 0 to `target` (ease-out cubic). Jumps straight there for reduced motion. */
export function useCountUp(target: number, duration = 850) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    let frame = 0;
    if (prefersReducedMotion()) {
      // Settle on the final value in a frame callback rather than synchronously,
      // so the effect never triggers a cascading render.
      frame = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(frame);
    }
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      setValue(Math.round(target * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}
