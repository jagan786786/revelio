import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { CAR_PHOTO } from "../../../shared/database/car-photos.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import type { CarPhoto } from "../../../shared/domain/car-photo.js";
import type { NewCarPhoto } from "../models/catalogue.model.js";
import type { CarPhotoRepository } from "./car-photo.repository.js";

const SQL_IMAGE = `SELECT image FROM car_photos WHERE id = $1 AND removed_at IS NULL`;

// Locked, so that two uploads for one model come one after the other.
const SQL_MODEL = `
  SELECT m.id, b.name || ' ' || m.name AS name
    FROM variants v JOIN models m ON m.id = v.model_id JOIN brands b ON b.id = m.brand_id
   WHERE v.id = $1
     FOR UPDATE OF m`;

const SQL_TAKE_DOWN = `
  UPDATE car_photos SET removed_at = now() WHERE model_id = $1 AND removed_at IS NULL`;

const SQL_ADD = `
  INSERT INTO car_photos AS f (model_id, image, width, height, author, licence, source_url,
                               permission, created_by)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
  RETURNING ${CAR_PHOTO} AS photo`;

export class PostgresCarPhotoRepository implements CarPhotoRepository {
  constructor(private readonly pool: Pool) {}

  async findImage(photoId: string): Promise<Buffer | null> {
    const { rows } = await this.pool.query<{ image: Buffer }>(SQL_IMAGE, [photoId]);
    return rows[0]?.image ?? null;
  }

  replace(
    variantId: string,
    photo: NewCarPhoto & { width: number; height: number },
    by: string,
  ): Promise<CarPhoto | null> {
    return withTransaction(this.pool, async (client) => {
      const model = await lockModel(client, variantId);
      if (!model) return null;
      await client.query(SQL_TAKE_DOWN, [model.id]);
      const { image, width, height, author, licence, sourceUrl, permission } = photo;
      const { rows } = await client.query<{ photo: CarPhoto }>(SQL_ADD, [
        ...[model.id, image, width, height, author, licence, sourceUrl, permission, by],
      ]);
      await recordActivity(client, {
        by,
        action: "car.photo_added",
        entity: "car",
        entityId: variantId,
        details: { model: model.name, author, licence, sourceUrl, permission },
      });
      return rows[0]?.photo ?? null;
    });
  }

  remove(variantId: string, by: string): Promise<boolean> {
    return withTransaction(this.pool, async (client) => {
      const model = await lockModel(client, variantId);
      if (!model) return false;
      const { rowCount } = await client.query(SQL_TAKE_DOWN, [model.id]);
      if (!rowCount) return false;
      await recordActivity(client, {
        by,
        action: "car.photo_removed",
        entity: "car",
        entityId: variantId,
        details: { model: model.name },
      });
      return true;
    });
  }
}

async function lockModel(client: PoolClient, variantId: string) {
  const { rows } = await client.query<{ id: string; name: string }>(SQL_MODEL, [variantId]);
  return rows[0];
}
