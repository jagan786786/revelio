-- 0022: what a shortlisted car's last look remembers, and an honest past for showrooms.

-- Every complete offer there was, with what this buyer would have paid, and the ones that ended
-- because their showroom has a new quote: [{offerId, payablePaise}]. Null = never looked, so the
-- next look is where alerts start from again.
ALTER TABLE wishlist_items
  ADD COLUMN known_offers jsonb CHECK (jsonb_typeof(known_offers) = 'array'),
  DROP COLUMN lowest_offer_id,
  DROP COLUMN seen_offer_ids;
UPDATE wishlist_items SET checked_at = NULL;

-- 0021 wrote down that every showroom had always been what it was that day. What we do know is what
-- staff saved (admin_activity), and what each showroom was when 0021 ran. The rest is unknown, which
-- is neither open nor closed.
ALTER TABLE showroom_activity
  ALTER COLUMN active DROP NOT NULL,
  ADD COLUMN source text NOT NULL DEFAULT 'recorded'
    CHECK (source IN ('recorded', 'admin_log', 'unknown')),
  ADD CHECK ((active IS NULL) = (source = 'unknown'));

WITH guessed AS (
  SELECT DISTINCT ON (s.id) a.id, a.active, s.id AS showroom_id, s.created_at, m.applied_at
    FROM showrooms s
    JOIN schema_migrations m ON m.version = '0021' AND s.created_at < m.applied_at
    JOIN showroom_activity a ON a.showroom_id = s.id
   ORDER BY s.id, a.id
), known_since AS (
  UPDATE showroom_activity a SET since = g.applied_at FROM guessed g WHERE a.id = g.id
), logged AS (
  SELECT g.showroom_id, l.created_at AS since, l.action, (l.details ->> 'isActive')::boolean AS active,
         g.active AS active_at_0021,
         lead(l.id) OVER (PARTITION BY g.showroom_id ORDER BY l.id) IS NULL AS is_last
    FROM guessed g
    JOIN admin_activity l ON l.entity_type = 'showroom' AND l.entity_id = g.showroom_id
     AND l.created_at < g.applied_at AND jsonb_typeof(l.details -> 'isActive') = 'boolean'
), past AS (
  -- The last thing on record isn't what 0021 found: it was changed some other way, at some time.
  SELECT showroom_id, since,
         CASE WHEN is_last AND active <> active_at_0021 THEN NULL ELSE active END AS active
    FROM logged
  UNION ALL
  SELECT showroom_id, created_at, NULL FROM guessed g
   WHERE NOT EXISTS (SELECT 1 FROM logged l
                      WHERE l.showroom_id = g.showroom_id AND l.action = 'showroom.added')
)
INSERT INTO showroom_activity (showroom_id, active, since, source)
SELECT showroom_id, active, since, CASE WHEN active IS NULL THEN 'unknown' ELSE 'admin_log' END
  FROM past ORDER BY since;

DROP INDEX showroom_activity_showroom_idx;
CREATE INDEX showroom_activity_showroom_idx ON showroom_activity (showroom_id, since, id);
