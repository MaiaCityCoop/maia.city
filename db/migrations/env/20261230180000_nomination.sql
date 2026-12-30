-- What people nominate for the Solarpunk League (api/ops/league.ts).
CREATE TABLE nomination (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    text NOT NULL,
  startup    text NOT NULL,
  country    text NOT NULL,
  line       text NOT NULL,
  categories text[] NOT NULL,
  -- Not everybody who loves a startup knows these.
  founders   text,
  site       text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX nomination_user ON nomination (user_id, created_at);
