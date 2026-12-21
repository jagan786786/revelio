"use client";

import { useSyncExternalStore } from "react";

import { onStorageOwnerChange, userLocalStorage } from "@/lib/user-storage";
import type { FairPrice, FairPriceInput } from "@/services/fairquote";

/**
 * The buyer's workspace: the car they're pricing and the checks they've run. It is kept in
 * this browser under the signed-in user only (see lib/user-storage): another person signing
 * in here starts empty, and sign-out wipes it. No contact details are ever part of it.
 */
export type PriceCheckRecord = {
  id: string;
  variantId: string;
  variantName: string;
  pincode: string;
  ownerType: FairPriceInput["ownerType"];
  payment: FairPriceInput["payment"];
  fairLow: number;
  fairHigh: number;
  checkedAt: string;
};

export type Workspace = {
  selection: FairPriceInput | null;
  history: PriceCheckRecord[];
  comparedAt: string | null;
};

export const HISTORY_LIMIT = 8;
const STORAGE_NAME = "workspace";
const EMPTY: Workspace = { selection: null, history: [], comparedAt: null };

let current: Workspace | null = null;
const listeners = new Set<() => void>();

function load(): Workspace {
  try {
    const raw = userLocalStorage.get(STORAGE_NAME);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<Workspace>;
    return {
      selection: parsed.selection ?? null,
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, HISTORY_LIMIT) : [],
      comparedAt: parsed.comparedAt ?? null,
    };
  } catch {
    return EMPTY;
  }
}

function getSnapshot(): Workspace {
  current ??= load();
  return current;
}

const getServerSnapshot = (): Workspace => EMPTY;

function notify() {
  listeners.forEach((listener) => listener());
}

// A different user (or nobody) now owns storage: drop what this tab holds and re-read.
if (typeof window !== "undefined") {
  onStorageOwnerChange(() => {
    current = null;
    notify();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key !== userLocalStorage.keyOf(STORAGE_NAME)) return;
    current = load();
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function update(change: (workspace: Workspace) => Workspace) {
  current = change(getSnapshot());
  userLocalStorage.set(STORAGE_NAME, JSON.stringify(current));
  notify();
}

/** Adds a check to the top of the history, replacing an earlier check of the same inputs. */
export function withPriceCheck(workspace: Workspace, price: FairPrice, now: Date): Workspace {
  const record: PriceCheckRecord = {
    id: [price.variantId, price.pincode, price.ownerType, price.payment].join("|"),
    variantId: price.variantId,
    variantName: price.variant.name,
    pincode: price.pincode,
    ownerType: price.ownerType,
    payment: price.payment,
    fairLow: price.fairLow,
    fairHigh: price.fairHigh,
    checkedAt: now.toISOString(),
  };
  return {
    ...workspace,
    selection: {
      variantId: price.variantId,
      pincode: price.pincode,
      ownerType: price.ownerType,
      payment: price.payment,
    },
    history: [record, ...workspace.history.filter((item) => item.id !== record.id)].slice(
      0,
      HISTORY_LIMIT,
    ),
  };
}

export const workspaceActions = {
  recordPriceCheck: (price: FairPrice) => update((ws) => withPriceCheck(ws, price, new Date())),
  markCompared: () => update((ws) => ({ ...ws, comparedAt: new Date().toISOString() })),
  clear: () => update(() => EMPTY),
};

export function useWorkspace(): Workspace {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** The current workspace outside React (tests, event handlers). */
export const workspaceSnapshot = (): Workspace => getSnapshot();

/** For tests: forget the cached snapshot so the next read goes to storage. */
export function resetWorkspaceCache() {
  current = null;
}
