/** Cache-Control values, so every controller says the same thing the same way. */
export const PUBLIC_CACHE_SECONDS = 300;

export const cacheControl = {
  /** Same for everyone and fine a few minutes stale: browsers and the CDN may keep it. */
  public: `public, max-age=${PUBLIC_CACHE_SECONDS}, stale-while-revalidate=60`,
  /** Public, but only for the next `seconds`. */
  publicFor: (seconds: number) =>
    seconds > 0 ? `public, max-age=${String(Math.floor(seconds))}` : "no-store",
  /** About one signed-in user: never stored by shared caches. */
  private: "private, no-store",
  noStore: "no-store",
} as const;
