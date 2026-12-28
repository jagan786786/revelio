/** SQL: the photo shown for a model now (alias `f`), as CarPhoto. Never the picture: it is large. */
export const CAR_PHOTO = `
  json_build_object('id', f.id, 'width', f.width, 'height', f.height, 'author', f.author,
                    'licence', f.licence, 'sourceUrl', f.source_url)`;

/** SQL: joins that photo to `modelId`; no row when there is none. */
export const joinCarPhoto = (modelId: string) =>
  `car_photos f ON f.model_id = ${modelId} AND f.removed_at IS NULL`;
