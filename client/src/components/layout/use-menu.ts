"use client";

import { useEffect, type RefObject } from "react";

import { closeMenu, focusMenuOpener, useMenuOpen } from "@/providers/ui-store";

/** From this width the sidebar has its own place beside the page (Tailwind's `xl`). */
const WIDE = "(min-width: 80rem)";

/**
 * Whether the menu is open over the page, and what that takes: focus goes into it and comes back
 * after, Escape closes it, the page behind doesn't scroll, and it closes on going to a page or when
 * the window grows wide enough not to need it. (AppFrame and MobileNav make the page behind inert.)
 */
export function useMenu(menu: RefObject<HTMLElement | null>, pathname: string): boolean {
  const open = useMenuOpen();

  useEffect(closeMenu, [pathname]);

  useEffect(() => {
    if (!open) return;
    menu.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };
    const wide = window.matchMedia(WIDE);
    const onWiden = () => {
      if (wide.matches) closeMenu();
    };
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWiden);
    return () => {
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWiden);
      document.body.style.overflow = overflow;
      // Once the page behind can take focus again.
      window.setTimeout(focusMenuOpener);
    };
  }, [menu, open]);

  return open;
}
