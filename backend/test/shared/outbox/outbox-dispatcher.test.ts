import { describe, expect, it, vi } from "vitest";
import {
  OutboxDispatcher,
  type OutboxHandler,
} from "../../../src/shared/outbox/outbox-dispatcher.js";
import type { ClaimedEvent, OutboxStore } from "../../../src/shared/outbox/outbox.js";

/** Holds events in memory. A failed event is due again only after `retry()`. */
class FakeStore implements OutboxStore {
  readonly due: ClaimedEvent[] = [];
  readonly delivered: number[] = [];
  readonly failed: { id: number; reason: string }[] = [];
  down = false;

  add(id: number, kind = "test.event") {
    this.due.push({ id, kind, payload: { id }, attempts: 1 });
  }
  claimNext() {
    return this.down
      ? Promise.reject(new Error("db down"))
      : Promise.resolve(this.due.shift() ?? null);
  }
  markDelivered({ id }: { id: number }) {
    this.delivered.push(id);
    return Promise.resolve(true);
  }
  readonly kept: number[] = [];
  keep({ id }: { id: number }) {
    this.kept.push(id);
    return Promise.resolve();
  }
  markFailed({ id }: { id: number }, reason: string) {
    this.failed.push({ id, reason });
    return Promise.resolve();
  }
}

function setUp(handler: OutboxHandler = () => Promise.resolve()) {
  const store = new FakeStore();
  const onError = vi.fn();
  const outbox = new OutboxDispatcher(store, { handlers: { "test.event": handler }, onError });
  return { store, onError, outbox };
}

describe("OutboxDispatcher", () => {
  it("delivers every due event, in order", async () => {
    const { store, outbox } = setUp();
    [1, 2, 3].forEach((id) => {
      store.add(id);
    });
    outbox.wake();
    await outbox.idle();
    expect(store.delivered).toEqual([1, 2, 3]);
  });

  it("records a failure and carries on with the next event", async () => {
    const { store, onError, outbox } = setUp((payload) =>
      (payload as { id: number }).id === 1 ? Promise.reject(new Error("boom")) : Promise.resolve(),
    );
    store.add(1);
    store.add(2);
    outbox.wake();
    await outbox.idle();
    expect(store.failed).toEqual([{ id: 1, reason: "boom" }]);
    expect(store.delivered).toEqual([2]);
    expect(onError).toHaveBeenCalledOnce();
  });

  it("keeps an event it has no handler for (a newer version may know it)", async () => {
    const { store, outbox } = setUp();
    store.add(1, "from.the.future");
    outbox.wake();
    await outbox.idle();
    expect(store.delivered).toEqual([]);
    expect(store.failed).toHaveLength(1);
  });

  it("doesn't miss an event stored while it is finishing", async () => {
    const { store, outbox } = setUp();
    outbox.wake(); // its claim has already found nothing…
    store.add(1);
    outbox.wake(); // …when this one arrives
    await outbox.idle();
    expect(store.delivered).toEqual([1]);
  });

  it("survives the database being down and delivers on the next wake", async () => {
    const { store, onError, outbox } = setUp();
    store.add(1);
    store.down = true;
    outbox.wake();
    await outbox.idle();
    expect(onError).toHaveBeenCalledWith(expect.any(Error), null);

    store.down = false;
    outbox.wake();
    await outbox.idle();
    expect(store.delivered).toEqual([1]);
  });

  it("stop() finishes the event in hand and takes no more", async () => {
    let finish: () => void = () => undefined;
    const { store, outbox } = setUp(() => new Promise<void>((resolve) => (finish = resolve)));
    store.add(1);
    store.add(2);
    outbox.wake();
    await vi.waitFor(() => {
      expect(store.due).toHaveLength(1);
    });
    await Promise.resolve();
    const stopped = outbox.stop();
    finish();
    await stopped;
    outbox.wake();
    expect(store.delivered).toEqual([1]);
    expect(store.due).toHaveLength(1);
  });

  it("doesn't count an event as delivered that another process has by now", async () => {
    const store = new FakeStore();
    store.markDelivered = () => Promise.resolve(false);
    store.add(1);
    const onDelivered = vi.fn();
    const outbox = new OutboxDispatcher(store, {
      handlers: { "test.event": () => Promise.resolve() },
      onDelivered,
    });
    outbox.wake();
    await outbox.idle();
    expect(onDelivered).not.toHaveBeenCalled();
  });

  it("says whether it gets anywhere: not before it starts, nor when one event hangs", async () => {
    vi.useFakeTimers();
    try {
      let finish: () => void = () => undefined;
      const { store, outbox } = setUp(() => new Promise<void>((resolve) => (finish = resolve)));
      expect(outbox.isMoving(60_000)).toBe(false);
      store.add(1);
      outbox.start();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(outbox.isMoving(60_000)).toBe(true);
      expect(store.kept.length).toBeGreaterThan(1); // nobody else takes it meanwhile
      await vi.advanceTimersByTimeAsync(20 * 60_000);
      expect(outbox.isMoving(60_000)).toBe(false);
      const kept = store.kept.length;
      await vi.advanceTimersByTimeAsync(60_000);
      expect(store.kept).toHaveLength(kept); // it hangs: another process may try
      finish();
      await outbox.idle();
      expect(outbox.isMoving(60_000)).toBe(true);
      await outbox.stop();
      expect(outbox.isMoving(60_000)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
