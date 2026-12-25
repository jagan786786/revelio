import { renderHook } from "@testing-library/react";
import { expect, it } from "vitest";

import { useRetryKey } from "@/hooks/use-retry-key";

it("keeps the key for a retry, and changes it with the content", () => {
  const { result } = renderHook(() => useRetryKey());
  const first = result.current({ amount: 1 });
  expect(result.current({ amount: 1 })).toBe(first);
  const second = result.current({ amount: 2 });
  expect(second).not.toBe(first);
  expect(result.current({ amount: 1 })).not.toBe(first);
});
