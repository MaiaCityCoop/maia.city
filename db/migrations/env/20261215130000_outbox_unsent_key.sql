-- One unsent write per key, for every adapter (2026-12-15). The old index forge_outbox_pending
-- spared parked pipeline writes; the pipeline is gone, so the plain rule holds. Added beside the
-- old index so the API still running during a deploy keeps working; a later migration drops the
-- old index with the rest of the pipeline.
CREATE UNIQUE INDEX IF NOT EXISTS forge_outbox_unsent ON forge_outbox (key) WHERE sent_at IS NULL;
