-- How each sound, picture and video was made (api/ops/recipes.ts), and the runs fal itself
-- remembers that did not come through fal.make (fal.ingest).
ALTER TABLE fal_run
  -- fal's own id of the request, so that no run is written down twice.
  ADD COLUMN request  text UNIQUE,
  -- Read back from fal's history: the limit of fal.make does not count it.
  ADD COLUMN recalled boolean NOT NULL DEFAULT false,
  -- The files that went in (reference pictures, voices), kept as ours like those that came out.
  ADD COLUMN given    jsonb NOT NULL DEFAULT '[]',
  ALTER COLUMN usd DROP NOT NULL,
  ADD CONSTRAINT fal_run_counts CHECK (recalled OR usd IS NOT NULL);
UPDATE fal_run SET request = substring(response_url FROM '/requests/([^/?]+)$');

CREATE TABLE recipe (
  hash       text PRIMARY KEY REFERENCES blob (hash),
  run        uuid REFERENCES fal_run (id),
  -- In words, for what was cut, mixed or made elsewhere, and the files it was made from.
  how        text,
  sources    text[] NOT NULL DEFAULT '{}',
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (run IS NOT NULL OR how IS NOT NULL)
);
INSERT INTO recipe (hash, run, created_by, created_at)
SELECT DISTINCT ON (b.hash) b.hash, r.id, r.created_by, r.created_at
FROM fal_run r, jsonb_array_elements(r.files) f JOIN blob b ON b.hash = f ->> 'hash'
ORDER BY b.hash, r.created_at;
