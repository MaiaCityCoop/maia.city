-- I-461: which installed version of the API answers. One row, written only by delivery/pointer.ts.
-- The front door reads it; no slot means that no version was ever switched on here.
create table delivery.front_door (
  one boolean primary key default true check (one),
  slot text check (slot ~ '^[a-z0-9]{1,20}$' and slot <> 'api'),
  candidate delivery.oid40,
  bundle delivery.digest,
  snapshot bigint,
  -- How many migrations had run when this version was switched on.
  migrations int,
  -- The version before, while it is still installed and may answer again.
  before jsonb check (before->>'slot' <> slot),
  generation bigint not null default 0,
  switched_at timestamptz,
  -- The delivery at work and the slot it overwrites, which is never the one that answers.
  claim uuid,
  claimed text check (claimed ~ '^[a-z0-9]{1,20}$' and claimed <> 'api'),
  claimed_at timestamptz,
  check (claimed is distinct from slot or claimed is null),
  check (num_nulls(slot, candidate, bundle, snapshot, migrations, switched_at) in (0, 6)),
  check (num_nulls(claim, claimed, claimed_at) in (0, 3))
);
insert into delivery.front_door default values;
revoke all on delivery.front_door from public;
