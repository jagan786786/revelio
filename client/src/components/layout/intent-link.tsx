"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

/**
 * A link that fetches its page when someone is about to use it (pointer, touch or keyboard focus
 * on it), not as soon as it is on screen. For long menus: fetching two dozen pages nobody asked for
 * would compete with the page they did ask for.
 */
export function IntentLink(props: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const [wanted, setWanted] = useState(false);
  const want = () => setWanted(true);
  return (
    <Link
      {...props}
      prefetch={wanted ? null : false}
      onMouseEnter={want}
      onTouchStart={want}
      onFocus={want}
    />
  );
}
