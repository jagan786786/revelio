"use client";

import { useState } from "react";

import { creditOf, LICENCES } from "@/lib/photo-credit";
import { cn } from "@/lib/utils";
import { photoUrl, type CarPhoto as Photo } from "@/services/fairquote";

type CarPhotoProps = {
  photo: Photo | null;
  /** The car, for whoever can't see the photo. */
  name: string;
  /** Written large where there is no photo. */
  model: string;
  /** Links to the photo's page and its licence; not inside something that is a link itself. */
  links?: boolean;
  /** At the top of a page: fetched at once. */
  first?: boolean;
  className?: string;
  creditClassName?: string;
};

/**
 * A real photo with its author and licence, or the model's name in its place: never another car, and
 * never a drawing. Spans, so that it can stand inside a link.
 */
export function CarPhoto({
  photo,
  name,
  model,
  links = false,
  first = false,
  className,
  creditClassName,
}: CarPhotoProps) {
  const [broken, setBroken] = useState<string | null>(null);
  const frame = cn("block aspect-[16/10] w-full overflow-hidden bg-background", className);
  const credit = cn(
    "block break-words px-2 pt-1 text-[11px] leading-snug text-muted-foreground",
    creditClassName,
  );
  if (!photo || broken === photo.id) {
    return (
      <span aria-hidden className="block">
        <span className={cn(frame, "flex items-center justify-center p-3")}>
          <span className="font-display text-balance text-center text-xl leading-tight text-ink/25 sm:text-2xl">
            {model}
          </span>
        </span>
        <span className={credit}>No photo yet</span>
      </span>
    );
  }
  return (
    <span className="block">
      <span className={frame}>
        <img
          src={photoUrl(photo.id)}
          alt={name}
          width={photo.width}
          height={photo.height}
          // The API answers only our own site, which it knows from the origin sent with this.
          crossOrigin="anonymous"
          loading={first ? "eager" : "lazy"}
          fetchPriority={first ? "high" : undefined}
          decoding="async"
          onError={() => setBroken(photo.id)}
          className="size-full object-cover"
        />
      </span>
      <span className={credit}>{links ? <LinkedCredit photo={photo} /> : creditOf(photo)}</span>
    </span>
  );
}

/** The author and the licence, each leading to its page. */
export function LinkedCredit({ photo: { author, licence, sourceUrl } }: { photo: Photo }) {
  const { name, url } = LICENCES[licence];
  const free = url !== null;
  const link = "underline underline-offset-2 hover:text-primary";
  const outside = { target: "_blank", rel: "noopener noreferrer" } as const;
  return (
    <>
      Photo:{" "}
      {sourceUrl ? (
        <a href={sourceUrl} className={link} {...outside}>
          {author}
        </a>
      ) : (
        author
      )}
      {name && ", "}
      {free ? (
        <a href={url} className={link} {...outside}>
          {name}
        </a>
      ) : (
        name
      )}
      {free && ", made smaller"}
    </>
  );
}
