-- Only the trusted stage observer writes this row after checking the deployment.
create table delivery.stage_evidence (
  snapshot bigint primary key references delivery.release(snapshot),
  candidate delivery.oid40 not null,
  manifest delivery.digest not null,
  artifact delivery.digest not null,
  policy delivery.digest not null,
  runner_sha delivery.oid40 not null,
  run_id text unique not null check(run_id ~ '^[1-9][0-9]*$'),
  attempt text not null check(attempt ~ '^[1-9][0-9]*$'),
  evidence delivery.digest not null,
  details jsonb not null check(jsonb_typeof(details)='object'),
  recorded_at timestamptz not null default now()
);

-- Keep the passkey evidence beside the authorized artifact. Legacy release IDs
-- cannot select these rows because only one coordinator can accept a signature.
alter table delivery.release
  add column id uuid unique not null default gen_random_uuid(),
  add column nonce text,
  add column challenge text,
  add column challenge_user text,
  add column challenge_expires timestamptz,
  add column signed_by text,
  add column signer_name text,
  add column credential_id text,
  add column assertion jsonb,
  add column signed_at timestamptz,
  add column signed_payload jsonb;
