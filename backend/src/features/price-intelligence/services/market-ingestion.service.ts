/**
 * SERVICE: keeps the figures in step with the quotes and purchases they are made from. Runs outside
 * buyers' requests: for each stored event, and once a day for everything.
 */
import {
  MARKET_SOURCE_TYPES,
  type MarketRecord,
  type MarketSourceRef,
} from "../../../shared/domain/market-source.js";
import type { Completeness } from "../engine/eligibility.js";
import type { ObservationRepository, RecordOutcome } from "../repositories/market.repository.js";

/** PORT: are all the charges there that a buyer pays? Null = no price to tell by (container.ts). */
export type CompletenessCheck = (record: MarketRecord) => Promise<Completeness>;

const PAGE = 200;
/** Changed again each time we looked: the outbox tries later. */
const LOOKS = 3;

export class MarketIngestionService {
  constructor(
    private readonly observations: ObservationRepository,
    private readonly isComplete: CompletenessCheck,
  ) {}

  /** For an event. Twice is the same as once. */
  async sourceChanged(event: MarketSourceRef & { eventId: string }): Promise<void> {
    await this.record(event, event.eventId);
  }

  /**
   * Once a day: takes in every source whose event never arrived (and, the first time, all there are),
   * looks again for
   * unusual prices, then works out every month again and compares. Null when it ran already, here or elsewhere.
   */
  async reconcile(): Promise<{ missed: number; drifted: number } | null> {
    const run = await this.observations.startReconciliation();
    if (run === null) return null;
    let missed = 0;
    for (const sourceType of MARKET_SOURCE_TYPES) {
      for (let after: string | null = null; ;) {
        const ids: string[] = await this.observations.listSources(sourceType, after, PAGE);
        for (const sourceId of ids) {
          if ((await this.record({ sourceType, sourceId }, null)) === "recorded") missed += 1;
        }
        after = ids.at(-1) ?? null;
        if (ids.length < PAGE) break;
      }
    }
    for (let after: string | null = null; ;) {
      after = await this.observations.flagUnusual(after, PAGE);
      if (after === null) break;
    }
    let drifted = 0;
    for (const month of await this.observations.listMonths()) {
      if (await this.observations.rebuild(month)) drifted += 1;
    }
    await this.observations.finishReconciliation(run, { missed, drifted });
    return { missed, drifted };
  }

  private async record(source: MarketSourceRef, eventId: string | null): Promise<RecordOutcome> {
    for (let look = 1; look <= LOOKS; look += 1) {
      const seen = await this.observations.read(source);
      if (!seen) return "unchanged";
      // Before the transaction: it asks the database too, and must not hold two connections.
      const complete = seen.status === "approved" ? await this.isComplete(seen) : null;
      const outcome = await this.observations.record(seen, complete, eventId);
      if (outcome !== "moved_on") return outcome;
    }
    throw new Error(`${source.sourceType} ${source.sourceId} keeps changing`);
  }
}
