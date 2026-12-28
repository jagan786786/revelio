"use client";

import { Rotate3d } from "lucide-react";
import { useRef, useState } from "react";

import { frameAt, placeSheet } from "@/lib/spin";
import { cn } from "@/lib/utils";

/**
 * A 360° view: drag it, or move the slider under it, to turn the car (or to look around in it). It is
 * one picture with all sides in it, so once it is here it turns without waiting.
 */
export function SpinView({
  src,
  frames,
  label,
  className,
}: {
  src: string;
  frames: number;
  /** What turns: "Mahindra Thar, outside". */
  label: string;
  className?: string;
}) {
  const [step, setStep] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [touched, setTouched] = useState(false);
  const drag = useRef<{ x: number; step: number; width: number } | null>(null);
  const frame = frameAt(step, frames);
  const degrees = Math.round((frame / frames) * 360);

  if (state === "failed") {
    return (
      <p role="alert" className="flex aspect-[16/10] items-center justify-center rounded-xl border">
        The 360° view didn’t load.
      </p>
    );
  }
  return (
    <div>
      <div
        className={cn(
          "relative aspect-[16/10] w-full cursor-grab touch-pan-y select-none overflow-hidden rounded-xl bg-background active:cursor-grabbing",
          className,
        )}
        onPointerDown={(event) => {
          drag.current = { x: event.clientX, step, width: event.currentTarget.clientWidth || 1 };
          event.currentTarget.setPointerCapture(event.pointerId);
          setTouched(true);
        }}
        onPointerMove={(event) => {
          const from = drag.current;
          if (!from) return;
          // Once across is once round.
          const moved = ((event.clientX - from.x) / from.width) * frames;
          setStep(from.step - Math.round(moved));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <img
          src={src}
          alt={label}
          crossOrigin={src.startsWith("blob:") ? undefined : "anonymous"}
          draggable={false}
          onLoad={() => setState("ready")}
          onError={() => setState("failed")}
          className={cn("absolute left-0 top-0 max-w-none", state === "loading" && "opacity-0")}
          style={placeSheet(frame, frames)}
        />
        {state === "loading" && (
          <p role="status" className="absolute inset-0 flex items-center justify-center text-sm">
            Loading the 360° view…
          </p>
        )}
        {state === "ready" && !touched && (
          <p className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <span className="flex items-center gap-2 rounded-full bg-ink/85 px-4 py-2 text-sm font-semibold text-white">
              <Rotate3d className="size-4" aria-hidden /> Drag to turn
            </span>
          </p>
        )}
      </div>
      <input
        type="range"
        min={0}
        max={frames - 1}
        value={frame}
        aria-label={`Turn: ${label}`}
        aria-valuetext={`${String(degrees)} degrees`}
        onChange={(event) => {
          setTouched(true);
          setStep(Number(event.target.value));
        }}
        className="mt-2 h-8 w-full cursor-pointer accent-primary"
      />
    </div>
  );
}
