import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { CAR_PHOTO } from "../../../shared/database/car-photos.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { isSpin, PHOTO_VIEWS, type CarPhoto } from "../../../shared/domain/car-photo.js";
import type { CarPhotoRepository, SizedCarPhoto } from "./car-photo.repository.js";

const SQL_LIST = `
  SELECT ${CAR_PHOTO} AS photo
    FROM car_photos f JOIN variants v ON v.model_id = f.model_id
   WHERE v.id = $1 AND f.removed_at IS NULL
   ORDER BY array_position($2::text[], f.view), f.position, f.id`;

const SQL_IMAGE = `SELECT image FROM car_photos WHERE id = $1 AND removed_at IS NULL`;

// Locked, so that two changes for one model come one after the other.
const SQL_MODEL = `
  SELECT m.id, b.name || ' ' || m.name AS name
    FROM variants v JOIN models m ON m.id = v.model_id JOIN brands b ON b.id = m.brand_id
   WHERE v.id = $1
     FOR UPDATE OF m`;
const SQL_MODEL_OF_PHOTO = `
  SELECT m.id, b.name || ' ' || m.name AS name
    FROM car_photos f JOIN models m ON m.id = f.model_id JOIN brands b ON b.id = m.brand_id
   WHERE f.id = $1
     FOR UPDATE OF m`;

const SQL_COUNT = `
  SELECT count(*)::int AS shown FROM car_photos
   WHERE model_id = $1 AND removed_at IS NULL AND frames IS NULL`;

const SQL_TAKE_DOWN_SPIN = `
  UPDATE car_photos SET removed_at = now()
   WHERE model_id = $1 AND view = $2 AND removed_at IS NULL`;

const SQL_ADD = `
  INSERT INTO car_photos AS f (model_id, view, part, frames, position, image, width, height,
                               author, licence, source_url, permission, created_by)
  SELECT $1::bigint, $2, $3, $4, coalesce(max(o.position), 0) + 1, $5, $6, $7, $8, $9, $10, $11, $12
    FROM car_photos o WHERE o.model_id = $1::bigint AND o.view = $2 AND o.removed_at IS NULL
  RETURNING ${CAR_PHOTO} AS photo`;

const SQL_PUT_FIRST = `
  UPDATE car_photos f
     SET position = (SELECT min(o.position) - 1 FROM car_photos o
                      WHERE o.model_id = f.model_id AND o.view = f.view AND o.removed_at IS NULL)
   WHERE f.id = $1 AND f.removed_at IS NULL`;

const SQL_REMOVE = `
  UPDATE car_photos SET removed_at = now() WHERE id = $1 AND removed_at IS NULL`;

type Model = { id: string; name: string };

export class PostgresCarPhotoRepository implements CarPhotoRepository {
  constructor(private readonly pool: Pool) {}

  async list(variantId: string): Promise<CarPhoto[]> {
    const { rows } = await this.pool.query<{ photo: CarPhoto }>(SQL_LIST, [variantId, PHOTO_VIEWS]);
    return rows.map(({ photo }) => photo);
  }

  async findImage(photoId: string): Promise<Buffer | null> {
    const { rows } = await this.pool.query<{ image: Buffer }>(SQL_IMAGE, [photoId]);
    return rows[0]?.image ?? null;
  }

  add(
    variantId: string,
    photo: SizedCarPhoto,
    { most, by }: { most: number; by: string },
  ): Promise<CarPhoto | "full" | null> {
    return withTransaction(this.pool, async (client) => {
      const model = await lockModel(client, SQL_MODEL, variantId);
      if (!model) return null;
      if (isSpin(photo.view)) {
        await client.query(SQL_TAKE_DOWN_SPIN, [model.id, photo.view]);
      } else {
        const { rows } = await client.query<{ shown: number }>(SQL_COUNT, [model.id]);
        if ((rows[0]?.shown ?? 0) >= most) return "full";
      }
      const { image, width, height, ...about } = photo;
      const { view, part, frames, author, licence, sourceUrl, permission } = about;
      const { rows } = await client.query<{ photo: CarPhoto }>(SQL_ADD, [
        ...[model.id, view, part, frames, image, width, height],
        ...[author, licence, sourceUrl, permission, by],
      ]);
      await recordActivity(client, {
        ...{ by, action: "car.photo_added", entity: "car", entityId: variantId },
        details: { model: model.name, ...about },
      });
      return rows[0]?.photo ?? null;
    });
  }

  putFirst(photoId: string, by: string): Promise<boolean> {
    return this.change(photoId, by, "car.photo_first", SQL_PUT_FIRST);
  }

  remove(photoId: string, by: string): Promise<boolean> {
    return this.change(photoId, by, "car.photo_removed", SQL_REMOVE);
  }

  private change(
    photoId: string,
    by: string,
    action: `car.${string}`,
    sql: string,
  ): Promise<boolean> {
    return withTransaction(this.pool, async (client) => {
      const model = await lockModel(client, SQL_MODEL_OF_PHOTO, photoId);
      if (!model) return false;
      const { rowCount } = await client.query(sql, [photoId]);
      if (!rowCount) return false;
      await recordActivity(client, {
        ...{ by, action, entity: "car", entityId: photoId },
        details: { model: model.name },
      });
      return true;
    });
  }
}

async function lockModel(client: PoolClient, sql: string, id: string): Promise<Model | undefined> {
  const { rows } = await client.query<Model>(sql, [id]);
  return rows[0];
}
