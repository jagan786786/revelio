"use client";

import { useAuth } from "@clerk/nextjs";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { setStorageOwner } from "@/lib/user-storage";

/**
 * Keeps browser state owned by whoever Clerk says is signed in. When that changes (sign-out,
 * or another account signs in on this browser), the previous person's stored data is wiped
 * and every cached API answer is dropped, so nothing of theirs is shown to, or readable by,
 * the next person.
 */
export function StorageOwnerSync() {
  const { isLoaded, userId } = useAuth();
  const queryClient = useQueryClient();
  const lastUser = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!isLoaded) return;
    const user = userId ?? null;
    setStorageOwner(user);
    // The query cache lives in memory for this tab; clear it when the person changes.
    if (lastUser.current !== undefined && lastUser.current !== user) queryClient.clear();
    lastUser.current = user;
  }, [isLoaded, userId, queryClient]);

  return null;
}
