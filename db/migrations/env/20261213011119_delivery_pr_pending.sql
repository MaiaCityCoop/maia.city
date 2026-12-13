-- A PR refused before send keeps its evidence but releases the branch key.
-- Pending and uncertain writes still serialize. The migrator wraps both statements.
DROP INDEX public.forge_outbox_pending;
CREATE UNIQUE INDEX forge_outbox_pending ON public.forge_outbox (key)
  WHERE sent_at IS NULL AND (kind <> 'pr' OR error IS DISTINCT FROM 'stale_before_send'
    OR body->>'intent' IS NULL OR body->>'holder' IS NULL OR body->>'token' IS NULL
    OR parked_at IS NULL OR task IS NOT NULL);
