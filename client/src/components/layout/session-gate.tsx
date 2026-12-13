"use client";

import type { ReactNode } from "react";

import { useSession } from "@/providers/session-store";
import { SignedOutScreen } from "./signed-out-screen";

/** The whole app (sidebar, top bar, pages) is for signed-in buyers only. */
export function SessionGate({ children }: { children: ReactNode }) {
  const session = useSession();
  return session.status === "signed-in" ? children : <SignedOutScreen />;
}
