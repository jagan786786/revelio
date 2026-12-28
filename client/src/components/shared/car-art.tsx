import { cn } from "@/lib/utils";

/** Which drawing, and its colour: always the same ones for the same model. */
const PAINTS = [
  "#1F4FD1",
  "#C42634",
  "#E07A5F",
  "#2F6B57",
  "#D9A300",
  "#5FA8A0",
  "#8A5A3C",
  "#7B6BB5",
] as const;
export function paintOf(model: string): string {
  let sum = 0;
  for (const letter of model) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  return PAINTS[sum % PAINTS.length]!;
}

/**
 * A drawn car, seen from the side, while we have no photos we may use. It stands for the kind of car,
 * not for the model, so it is decoration: screen readers skip it.
 */
export function CarArt({
  model,
  low = false,
  className,
}: {
  model: string;
  /** A hatchback or a saloon; anything else is drawn tall. */
  low?: boolean;
  className?: string;
}) {
  const paint = paintOf(model);
  return (
    <svg viewBox="0 0 320 136" aria-hidden className={cn("block h-auto w-full", className)}>
      <ellipse cx="162" cy="124" rx="142" ry="6" fill="var(--color-ink)" opacity="0.13" />
      {low ? <Low paint={paint} /> : <Tall paint={paint} />}
    </svg>
  );
}

function Tall({ paint }: { paint: string }) {
  return (
    <>
      <path
        d="M16 100 C12 84 16 68 32 63 L82 53 C96 34 108 22 128 20 L258 18 C278 18 288 26 294 44 L303 62 C307 70 308 84 307 98 L300 106 L22 106 Z"
        fill={paint}
      />
      <path
        d="M124 14 L252 13"
        stroke="var(--color-ink)"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M96 53 C108 37 116 30 130 29 L160 28 L160 53 Z M168 28 L210 28 L214 53 L168 53 Z M218 28 L256 27 C270 28 276 36 281 53 L222 53 Z"
        fill="#1B3357"
      />
      <path d="M108 53 C116 42 122 36 134 34 L146 34 L128 53 Z" fill="#FFFFFF" opacity="0.22" />
      <path
        d="M164 56 L164 98 M218 56 L218 74"
        stroke="var(--color-ink)"
        strokeWidth="1.5"
        opacity="0.35"
        fill="none"
      />
      <path
        d="M174 64 L188 64 M106 64 L120 64"
        stroke="var(--color-ink)"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.5"
      />
      <path d="M18 74 L38 69 L42 76 L18 82 Z" fill="#FFF3C2" />
      <path d="M295 56 L302 60 L306 80 L298 80 Z" fill="#C42634" />
      <path d="M16 98 L307 98 L300 108 L22 108 Z" fill="var(--color-ink)" opacity="0.8" />
      <Wheel x={76} y={100} r={27} />
      <Wheel x={248} y={100} r={27} />
    </>
  );
}

function Low({ paint }: { paint: string }) {
  return (
    <>
      <path
        d="M20 102 C16 88 22 76 40 71 L92 60 C110 42 126 32 150 31 L200 32 C228 34 250 48 264 64 L284 69 C298 74 300 86 299 100 L292 108 L26 108 Z"
        fill={paint}
      />
      <path
        d="M106 60 C120 47 132 41 150 40 L166 40 L166 60 Z M174 40 L200 41 C214 43 230 50 240 61 L174 60 Z"
        fill="#1B3357"
      />
      <path d="M118 60 C128 50 136 46 148 45 L156 45 L140 60 Z" fill="#FFFFFF" opacity="0.22" />
      <path d="M170 63 L170 100" stroke="var(--color-ink)" strokeWidth="1.5" opacity="0.35" />
      <path
        d="M180 71 L193 71 M114 71 L127 71"
        stroke="var(--color-ink)"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.5"
      />
      <path d="M24 82 L46 74 L52 80 L24 90 Z" fill="#FFF3C2" />
      <path d="M280 70 L295 76 L297 88 L284 82 Z" fill="#C42634" />
      <Wheel x={80} y={103} r={24} />
      <Wheel x={242} y={103} r={24} />
    </>
  );
}

function Wheel({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={r} fill="var(--color-ink)" />
      <circle cx={x} cy={y} r={r * 0.56} fill="#D9DFE8" />
      <circle cx={x} cy={y} r={5} fill="#5A6578" />
    </>
  );
}
