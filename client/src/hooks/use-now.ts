"use client";

import { useEffect, useState } from "react";

const MINUTE = 60_000;

/**
 * The time, kept right to the minute for as long as the page is open: it moves on as each minute
 * starts, and when somebody comes back to the tab or wakes the phone, where timers had stopped.
 */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const wait = () => {
      timer = window.setTimeout(tick, MINUTE - (Date.now() % MINUTE));
    };
    const tick = () => {
      setNow(new Date());
      wait();
    };
    const back = () => {
      if (document.visibilityState !== "visible") return;
      window.clearTimeout(timer);
      tick();
    };
    wait();
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);
  return now;
}
