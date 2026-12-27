"use client";

import { MapPin } from "lucide-react";
import Link from "next/link";

import { routes } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { usePlace } from "../hooks/use-place";

/** The chosen place, in the top bar: says which prices these are, and leads to changing it. */
export function PlaceLink({ className }: { className?: string }) {
  const { isLoaded, pincode, place } = usePlace();
  if (!isLoaded) return null;
  const name = pincode === null ? "Location" : (place?.locality ?? pincode);
  return (
    <Link
      href={routes.location}
      aria-label={pincode === null ? "Choose your location" : `Your location: ${name}. Change it`}
      className={cn(
        "inline-flex h-8 min-w-0 items-center gap-1.5 rounded-full border bg-background px-3 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <MapPin className="size-3.5 shrink-0 text-primary" aria-hidden />
      <span className="truncate max-[359px]:sr-only">{name}</span>
    </Link>
  );
}
