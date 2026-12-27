"use client";

import { useState } from "react";

import { findNearestPincode } from "@/services/fairquote";

const TIMEOUT_MS = 10_000;

/**
 * Finds the pincode for where the buyer is, only when they press the button. Every way it can fail
 * ends in the same place: type the pincode. The position itself is kept nowhere.
 */
export function useMyPincode(onFound: (pincode: string) => void) {
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const find = async () => {
    setLooking(true);
    setProblem(null);
    try {
      const { coords } = await askBrowser();
      const nearest = await findNearestPincode({
        // About a kilometre: enough for a pincode, and all we send.
        latitude: Math.round(coords.latitude * 100) / 100,
        longitude: Math.round(coords.longitude * 100) / 100,
      }).catch(() => null);
      if (nearest) onFound(nearest.pincode);
      else setProblem("We don’t cover a pincode near you. Enter one.");
    } catch {
      setProblem("We can’t see your location. Enter your pincode.");
    } finally {
      setLooking(false);
    }
  };
  return { find: () => void find(), looking, problem };
}

const askBrowser = () =>
  new Promise<GeolocationPosition>((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("no geolocation"));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      timeout: TIMEOUT_MS,
      maximumAge: 10 * 60_000,
    });
  });
