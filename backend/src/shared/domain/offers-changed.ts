/**
 * EVENT: the offers buyers see from a showroom may have changed: a quote was withdrawn, corrected
 * or turned down, or the showroom was opened, closed or moved. Stored by the features that make such
 * a change, for whoever remembers prices. (An offer that starts has its own event,
 * showroom.offer_published; one that ends by date has none, so prices are also looked at every day.)
 */
import type { PoolClient } from "pg";
import { z } from "zod";
import { addToOutbox } from "../outbox/outbox.js";
import { showroomId, variantId } from "../validation/fields.js";

export const OFFERS_CHANGED = "showroom.offers_changed";
/** Without a car: all of the showroom's. */
export type OffersChanged = { showroomId: string; variantId?: string | undefined };
export const offersChangedEvent = z.object({ showroomId, variantId: variantId.optional() });

export const announceOffersChanged = (
  client: PoolClient,
  { showroomId, variantId }: OffersChanged,
): Promise<void> =>
  addToOutbox(client, {
    kind: OFFERS_CHANGED,
    payload: { showroomId, ...(variantId !== undefined && { variantId }) },
  });
