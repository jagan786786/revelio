"use client";

import { useState } from "react";

import { findNearestPlace, type Place } from "@/services/fairquote";

const TIMEOUT_MS = 10_000;

/**
 * Finds the place where the buyer is, only when they press the button. Every way it can fail ends in
 * the same place: choose it by hand. The position itself is kept nowhere.
 */
export function useMyPlace(onFound: (place: Place) => void) {
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const find = async () => {
    setLooking(true);
    setProblem(null);
    try {
      const { coords } = await askBrowser();
      const nearest = await findNearestPlace({
        // About a kilometre: enough for a pincode, and all we send.
        latitude: Math.round(coords.latitude * 100) / 100,
        longitude: Math.round(coords.longitude * 100) / 100,
      }).catch(() => undefined);
      if (nearest) onFound(nearest);
      else if (nearest === null) setProblem("We don’t know a pincode near you yet. Enter one.");
      else setProblem("That didn’t work. Enter your pincode, or try again.");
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
