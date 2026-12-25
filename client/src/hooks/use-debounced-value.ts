import { useEffect, useState } from "react";

/** `value`, once it has stayed the same for `delayMs`: so typing a number asks once, not per digit. */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [settled, setSettled] = useState(value);
  const content = JSON.stringify(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(JSON.parse(content) as T), delayMs);
    return () => window.clearTimeout(timer);
  }, [content, delayMs]);
  return settled;
}
