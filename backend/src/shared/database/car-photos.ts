/** SQL: a photo (alias `f`) as CarPhoto. Never the picture: it is large. */
export const CAR_PHOTO = `
  json_build_object('id', f.id, 'view', f.view, 'part', f.part, 'frames', f.frames,
                    'width', f.width, 'height', f.height, 'author', f.author,
                    'licence', f.licence, 'sourceUrl', f.source_url)`;

/** SQL to join: the photo that stands for `modelId` in a list, the first one outside. */
export const firstCarPhoto = (modelId: string) => `LATERAL (
    SELECT id, view, part, frames, width, height, author, licence, source_url FROM car_photos
     WHERE model_id = ${modelId} AND view = 'exterior' AND removed_at IS NULL
     ORDER BY position LIMIT 1) f ON true`;
