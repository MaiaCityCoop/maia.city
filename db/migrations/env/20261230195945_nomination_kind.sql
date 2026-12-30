-- Who somebody on the league's list is for us (a founder, or an investor, network or voice that
-- leads to founders) and what they are about, in words of our own (api/ops/league.ts).
ALTER TABLE nomination
  ADD COLUMN kind text NOT NULL DEFAULT 'founder'
    CHECK (kind IN ('founder', 'investor', 'network', 'voice')),
  ADD COLUMN topics text[] NOT NULL DEFAULT '{}';
