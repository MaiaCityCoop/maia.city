-- What devices reported about runs of the engine's documents (api/engine/trace.ts). A run names the
-- versions that played, never who watched. Old ones are deleted as new ones come.
CREATE TABLE engine_run (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_id     text NOT NULL REFERENCES engine_doc(id) ON DELETE CASCADE,
  -- What the site and its kernel were: the deployed commit.
  site       text NOT NULL,
  trace      jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX engine_run_at ON engine_run (created_at DESC);
