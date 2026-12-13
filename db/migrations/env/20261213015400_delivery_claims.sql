-- Match CLAIM_LOCK in api/ops/tx.ts. Take member locks in fence order before
-- the stream, since submitting an intent can already hold its claim row.
create function delivery.end_claims(members jsonb) returns void language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('claim:' || i, 0))
  from (select distinct (m->>'intent')::uuid::text as i
        from jsonb_array_elements(members) m order by 1) ids;
  -- Keep the same row order as session renewal, which locks claims directly.
  with held as materialized (
    select intent_id from public.claim where holder is not null and intent_id in (
      select (m->>'intent')::uuid from jsonb_array_elements(members) m
    ) order by intent_id for update
  )
  update public.claim c set holder=null, expires_at=clock_timestamp()
  from held h where c.intent_id=h.intent_id;
end $$;
revoke execute on function delivery.end_claims(jsonb) from public;

-- Any failed observation rolls back the lease changes in the same statement.
create or replace function delivery.observe(k bigint, tip delivery.oid40, bundle delivery.digest, health delivery.digest)
returns void language plpgsql as $$
declare covered jsonb;
begin
  select members into covered from delivery.release
    where snapshot=k and receipt is not null and observed is null;
  if covered is null then raise exception 'unexpected deployment'; end if;
  perform delivery.end_claims(covered);
  perform from delivery.stream for update;
  update delivery.release r set observed=health from delivery.snapshot j, delivery.stream s
    where r.snapshot=k and j.id=k and j.candidate=tip and j.artifact=bundle and health is not null
      and j.policy=s.policy and j.state='green' and r.members=covered and covered=delivery.members_through(k)
      and r.receipt is not null and r.observed is null
      and not exists(select from delivery.release where snapshot>k and receipt is not null);
  if not found then raise exception 'unexpected deployment'; end if;
end $$;
