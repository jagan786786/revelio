import { cn } from "@/lib/utils";

/**
 * A car we have no photo of: its name, as on the back of the car. On the colour of its number plate's
 * kind: in India an electric car's plate is green.
 */
export function NamePlate({
  brand,
  model,
  electric,
  className,
}: {
  brand: string;
  model: string;
  electric: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex flex-col justify-between gap-3 p-4 text-white sm:p-5",
        electric ? "bg-sign" : "bg-ink",
        className,
      )}
    >
      <span className="text-sm text-white/80">{brand}</span>
      <span className="flex items-end gap-3">
        <span className="font-display min-w-0 text-[1.6rem] leading-none [overflow-wrap:anywhere] sm:text-[1.9rem]">
          {model}
        </span>
        <span aria-hidden className="mb-1 h-[3px] min-w-4 flex-1 bg-white/35" />
      </span>
    </span>
  );
}
