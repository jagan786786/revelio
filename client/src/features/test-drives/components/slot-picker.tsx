import { Button } from "@/components/ui/button";
import { formatMoment } from "@/lib/dates";
import type { TestDriveSlot } from "@/services/fairquote";

/** Free times as buttons, in Indian time. */
export function SlotPicker({
  slots,
  chosen,
  onChoose,
}: {
  slots: TestDriveSlot[];
  chosen: string | null;
  onChoose: (slot: TestDriveSlot) => void;
}) {
  return (
    <ul className="flex flex-wrap gap-2">
      {slots.map((slot) => (
        <li key={slot.id}>
          <Button
            type="button"
            size="sm"
            variant={slot.id === chosen ? "default" : "outline"}
            aria-pressed={slot.id === chosen}
            onClick={() => onChoose(slot)}
          >
            {formatMoment(slot.startsAt)}, {slot.car}
          </Button>
        </li>
      ))}
    </ul>
  );
}
