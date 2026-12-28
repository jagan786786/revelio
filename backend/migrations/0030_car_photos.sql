-- Real photos of cars, one at a time for a model, and why we may show each: whose it is, under which
-- licence, and where that can be read. Without those a photo can't be stored.
CREATE TABLE car_photos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id     bigint NOT NULL REFERENCES models (id),
  -- A JPEG, made small in the browser of whoever uploads it.
  image        bytea NOT NULL CHECK (octet_length(image) BETWEEN 1 AND 409600),
  width        smallint NOT NULL CHECK (width BETWEEN 1 AND 2000),
  height       smallint NOT NULL CHECK (height BETWEEN 1 AND 2000),
  author       text NOT NULL CHECK (author <> ''),
  licence      text NOT NULL CHECK (licence IN ('cc0', 'cc-by-2.0', 'cc-by-3.0', 'cc-by-4.0',
                 'cc-by-sa-2.0', 'cc-by-sa-3.0', 'cc-by-sa-4.0', 'permission', 'own')),
  -- The page it comes from.
  source_url   text CHECK (source_url LIKE 'https://%'),
  -- Who allowed it, and when. For us, never shown to buyers.
  permission   text,
  created_by   text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  -- Replaced or taken down: kept, and no longer served to anybody.
  removed_at   timestamptz,
  CHECK (licence IN ('permission', 'own') OR source_url IS NOT NULL),
  CHECK (licence <> 'permission' OR permission IS NOT NULL)
);
-- Two people uploading at once can't both win.
CREATE UNIQUE INDEX car_photos_one_shown ON car_photos (model_id) WHERE removed_at IS NULL;
