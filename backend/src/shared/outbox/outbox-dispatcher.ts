/**
 * Delivers outbox events to their handlers, one at a time per process.
 *
 * - `wake()` starts delivering now, without making the caller wait. Call it after a commit.
 * - `start()` also checks every few seconds, which is what retries failed events and picks up
 *   any left by a process that died.
 *
 * AT LEAST ONCE: if a process dies between handling an event and marking it delivered, it is
 * handled again. Handlers must be idempotent (notifications have a dedupe key).
 */
import type { ClaimedEvent, OutboxStore } from "./outbox.js";

export type OutboxHandler = (payload: unknown) => Promise<unknown>;

export type OutboxDispatcherOptions = {
  /** Event kind → what to do with it. */
  handlers: Readonly<Record<string, OutboxHandler>>;
  onDelivered?: (event: Pick<ClaimedEvent, "id" | "kind">) => void;
  onError?: (error: unknown, event: Pick<ClaimedEvent, "id" | "kind" | "attempts"> | null) => void;
  pollMs?: number;
};

const DEFAULT_POLL_MS = 15_000;
/** A claim holds 30 seconds at least; one that takes longer says so before that. */
const KEEP_EVERY_MS = 10_000;
/** One that takes this long hangs: let another process try. */
const KEEP_AT_MOST_MS = 10 * 60_000;

export class OutboxDispatcher {
  private readonly handlers: ReadonlyMap<string, OutboxHandler>;
  private readonly onError: NonNullable<OutboxDispatcherOptions["onError"]>;
  private readonly onDelivered: NonNullable<OutboxDispatcherOptions["onDelivered"]>;
  private readonly pollMs: number;
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<void> | null = null;
  private wokenAgain = false;
  private stopped = false;
  private movedAt = 0;

  constructor(
    private readonly store: OutboxStore,
    options: OutboxDispatcherOptions,
  ) {
    this.handlers = new Map(Object.entries(options.handlers));
    this.onError = options.onError ?? (() => undefined);
    this.onDelivered = options.onDelivered ?? (() => undefined);
    this.pollMs = options.pollMs ?? DEFAULT_POLL_MS;
  }

  start(): void {
    if (this.stopped || this.timer) return;
    this.movedAt = Date.now(); // it gets the same time for its first look
    this.timer = setInterval(() => {
      this.wake();
    }, this.pollMs);
    this.timer.unref();
    this.wake();
  }

  wake(): void {
    if (this.stopped) return;
    this.wokenAgain = true;
    this.running ??= this.run();
  }

  /** Has it looked for an event, or finished one, in this time? False if it was never started, or hangs. */
  isMoving(withinMs: number): boolean {
    return !this.stopped && Date.now() - this.movedAt < withinMs;
  }

  /** Resolves when nothing is being delivered. */
  async idle(): Promise<void> {
    while (this.running) await this.running;
  }

  /** Finishes the event in hand and takes no more. The rest stay stored for the next start. */
  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    await this.idle();
  }

  private async run(): Promise<void> {
    // A wake() during the last (empty) claim sets the flag, so its event isn't left waiting.
    while (this.wokenAgain && !this.isStopped()) {
      this.wokenAgain = false;
      while (!this.isStopped() && (await this.deliverNext()));
    }
    // Same turn as the check above: no wake() can slip in between.
    this.running = null;
  }

  /** A method, so the compiler knows `stop()` can change it while we wait. */
  private isStopped(): boolean {
    return this.stopped;
  }

  private async keeping(event: ClaimedEvent, handle: OutboxHandler): Promise<void> {
    const until = Date.now() + KEEP_AT_MOST_MS;
    const timer = setInterval(() => {
      if (Date.now() > until) return;
      // Failing to say so is no reason to stop: another process may handle it too, which is safe.
      void this.store.keep(event).catch(() => undefined);
    }, KEEP_EVERY_MS);
    try {
      await handle(event.payload);
    } finally {
      clearInterval(timer);
    }
  }

  /** True when an event was taken (delivered or not), so there may be more. Never throws. */
  private async deliverNext(): Promise<boolean> {
    let event: ClaimedEvent | null = null;
    try {
      event = await this.store.claimNext();
      this.movedAt = Date.now();
      if (!event) return false;
      const handler = this.handlers.get(event.kind);
      if (!handler) throw new Error(`no handler for outbox event "${event.kind}"`);
      await this.keeping(event, handler);
      if (await this.store.markDelivered(event)) this.onDelivered(event);
      this.movedAt = Date.now();
      return true;
    } catch (error) {
      this.onError(error, event && { id: event.id, kind: event.kind, attempts: event.attempts });
      if (!event) return false; // storage is down: the next poll tries again
      const reason = error instanceof Error ? error.message : String(error);
      await this.store.markFailed(event, reason).catch(() => undefined);
      return true;
    }
  }
}
