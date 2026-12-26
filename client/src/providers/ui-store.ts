"use client";

import { useSyncExternalStore } from "react";

/**
 * Layout state for this browser.
 *
 * - Collapsed: whether the sidebar shows icons only on a wide window (1280 px). A preference, stored in
 *   localStorage when it's available; otherwise it lasts for the visit.
 * - Menu open: whether the full menu lies over the page on anything narrower. Never stored.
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

let menuOpen = false;
const menuListeners = new Set<() => void>();

function subscribeToMenu(listener: () => void) {
  menuListeners.add(listener);
  return () => menuListeners.delete(listener);
}

export function setMenuOpen(next: boolean) {
  if (menuOpen === next) return;
  menuOpen = next;
  menuListeners.forEach((listener) => listener());
}

export function useMenuOpen(): boolean {
  return useSyncExternalStore(
    subscribeToMenu,
    () => menuOpen,
    () => false,
  );
}
