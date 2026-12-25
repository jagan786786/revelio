import { useCallback, useRef } from "react";

/**
 * The Idempotency-Key for sending `content`: the same content again (a retry, a double click) gets
 * the same key, so the API stores one; anything else gets a new one.
 */
export function useRetryKey(): (content: unknown) => string {
  const last = useRef<{ content: string; key: string } | null>(null);
  return useCallback((content) => {
    const text = JSON.stringify(content);
    if (last.current?.content !== text) last.current = { content: text, key: crypto.randomUUID() };
    return last.current.key;
  }, []);
}
