"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

/** Copies text and confirms with a toast; `copied` flips back after `resetAfter` ms. */
export function useCopyToClipboard(resetAfter = 2_000) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = useCallback(
    async (text: string, successMessage = "Copied to clipboard") => {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        toast.success(successMessage);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), resetAfter);
        return true;
      } catch {
        toast.error("Copy isn't available in this browser. Select the text to copy it.");
        return false;
      }
    },
    [resetAfter],
  );

  return { copied, copy };
}
