import { routes } from "@/config/navigation";

const BACK = "back";

/** To the location page, and back to this page once a place is chosen. */
export const locationHref = (from: string): string =>
  from === routes.home || from === routes.location
    ? routes.location
    : `${routes.location}?${new URLSearchParams({ [BACK]: from }).toString()}`;

/** The page to go back to: only one of our own, whatever a link says. */
export function backFrom(search: string, origin: string): string {
  const back = new URLSearchParams(search).get(BACK);
  if (!back?.startsWith("/")) return routes.home;
  const url = new URL(back, origin);
  // Without what it was asked with: that can be about the place they had before.
  return url.origin === origin ? url.pathname : routes.home;
}
