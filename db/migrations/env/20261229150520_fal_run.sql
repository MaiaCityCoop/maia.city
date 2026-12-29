-- What was asked of fal (api/ops/fal.ts): the ledger its spending limit counts, and what came out.
CREATE TABLE fal_run (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model        text NOT NULL,
  input        jsonb NOT NULL,
  -- What it counts for: fal's own price for the request, or, where fal has none, all that was agreed.
  usd          numeric(12, 6) NOT NULL CHECK (usd >= 0),
  -- asked: sent, and no answer known (it still counts); refused: fal took nothing of it.
  state        text NOT NULL CHECK (state IN ('asked', 'running', 'done', 'failed', 'refused')),
  status_url   text,
  response_url text,
  output       jsonb,
  files        jsonb NOT NULL DEFAULT '[]',
  created_by   text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX fal_run_at ON fal_run (created_at DESC);
