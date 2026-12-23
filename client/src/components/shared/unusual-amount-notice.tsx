import { TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

/** The API found something (an amount, a date) that looks like a typing mistake: fix it, or say it is right. */
export function UnusualAmountNotice({
  message,
  pending,
  onConfirm,
}: {
  message: string | null;
  pending: boolean;
  onConfirm: () => void;
}) {
  if (message === null) return null;
  return (
    <div role="alert" className="flex gap-3 rounded-lg bg-warning-soft p-4 text-sm">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <div className="space-y-3">
        <p>{message}</p>
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={onConfirm}>
          It’s right, save
        </Button>
      </div>
    </div>
  );
}
