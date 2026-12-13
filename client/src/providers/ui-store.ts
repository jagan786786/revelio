"use client";

import { useSyncExternalStore } from "react";

/**
 * Layout preferences for this browser: whether the desktop sidebar is collapsed to icons.
 * Stored in localStorage when it's available; otherwise it lasts for the visit.
 */
const STORAGE_KEY = "fairquote:sidebar-collapsed";

let collapsed: boolean | null = null;
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getSnapshot(): boolean {
  collapsed ??= read();
  return collapsed;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setSidebarCollapsed(next: boolean) {
  collapsed = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
  } catch {
    // Storage unavailable: keep the choice in memory.
  }
  listeners.forEach((listener) => listener());
}

export function useSidebarCollapsed(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
