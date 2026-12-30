-- The list of founders the league works from: what people nominated, and what we put there
-- ourselves (api/ops/league.ts). What we add may be no more than a name.
ALTER TABLE nomination
  ALTER COLUMN startup DROP NOT NULL,
  ALTER COLUMN country DROP NOT NULL,
  ALTER COLUMN line DROP NOT NULL,
  ADD COLUMN stage text NOT NULL DEFAULT 'submitted'
    CHECK (stage IN ('submitted', 'reviewed', 'draft', 'posted')),
  ADD COLUMN note text,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  ADD CONSTRAINT nomination_named CHECK (startup IS NOT NULL OR founders IS NOT NULL);
