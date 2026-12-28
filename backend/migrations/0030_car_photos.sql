-- Real photos of a model, outside and inside, and why we may show each: whose it is, under which
-- licence, and where that can be read. Without those a photo can't be stored.
CREATE TABLE car_photos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id     bigint NOT NULL REFERENCES models (id),
  -- 'spin-…': a 360° view. One picture with many in it, four in a row, each turned a little further.
  view         text NOT NULL CHECK (view IN ('exterior', 'interior', 'spin-exterior',
                                             'spin-interior')),
  -- What it shows: 'dashboard', 'boot' (the API has the list). A 360° view shows everything.
  part         text CHECK (part <> ''),
  frames       smallint CHECK (frames BETWEEN 12 AND 36),
  -- Lowest first. The first one outside stands for the car in every list.
  position     integer NOT NULL,
  -- A JPEG, made small in the browser of whoever uploads it.
  image        bytea NOT NULL,
  width        smallint NOT NULL CHECK (width > 0),
  height       smallint NOT NULL CHECK (height > 0),
  author       text NOT NULL CHECK (author <> ''),
  licence      text NOT NULL CHECK (licence IN ('cc0', 'cc-by-2.0', 'cc-by-3.0', 'cc-by-4.0',
                 'cc-by-sa-2.0', 'cc-by-sa-3.0', 'cc-by-sa-4.0', 'permission', 'own')),
  -- The page it comes from.
  source_url   text CHECK (source_url LIKE 'https://%'),
  -- Who allowed it, and when. For us, never shown to buyers.
  permission   text,
  created_by   text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  -- Taken down, or a 360° view replaced by a new one: kept, and no longer served to anybody.
  removed_at   timestamptz,
  CHECK (octet_length(image) BETWEEN 1 AND
         CASE WHEN view LIKE 'spin-%' THEN 1572864 ELSE 409600 END),
  CHECK ((view LIKE 'spin-%') = (frames IS NOT NULL)),
  CHECK ((view LIKE 'spin-%') = (part IS NULL)),
  CHECK (licence IN ('permission', 'own') OR source_url IS NOT NULL),
  CHECK (licence <> 'permission' OR permission IS NOT NULL)
);
CREATE INDEX car_photos_shown ON car_photos (model_id, view, position) WHERE removed_at IS NULL;
-- One 360° view outside and one inside. Two people uploading at once can't both win.
CREATE UNIQUE INDEX car_photos_one_spin ON car_photos (model_id, view)
  WHERE removed_at IS NULL AND view LIKE 'spin-%';
