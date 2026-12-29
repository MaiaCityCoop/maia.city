-- A document somebody put away: it leaves the lists, and nothing of it is lost.
ALTER TABLE engine_doc ADD COLUMN archived_at timestamptz;
