-- I-439. A signature covers all changes since the last observed deployment.
-- The stream lock serializes release decisions with finish, never with external I/O.
alter table delivery.release add column members jsonb;

-- Reject stale green rows, including a repeated candidate under a later snapshot.
-- Do not assemble the next consent while its lower boundary is still moving.
create view delivery.stageable as
select j.* from delivery.stream s join delivery.snapshot j
  on j.candidate=s.verified and j.policy=s.policy and j.state='green'
where not exists(select from delivery.snapshot newer where newer.state='green' and newer.id>j.id)
  and not exists(select from delivery.release r where r.receipt is not null
                 and (r.observed is null or r.snapshot>=j.id));

-- JSON string identifiers retain all bigint digits in the browser.
create function delivery.members_through(k bigint) returns jsonb language sql stable as $$
  select jsonb_agg(jsonb_build_object('snapshot',j.id::text,'id',c.id::text,
    'intent',c.intent,'head',c.head,'review',c.review) order by j.id,m.position)
  from delivery.snapshot j
  cross join lateral unnest(j.members) with ordinality as m(id,position)
  join delivery.change c on c.id=m.id
  where j.state='green' and j.id<=k and m.id<>all(j.conflicts)
    and j.id>coalesce((select max(snapshot) from delivery.release where observed is not null),0)
$$;
revoke execute on function delivery.members_through(bigint) from public;

create or replace function delivery.stage(k bigint, bundle delivery.digest, result delivery.digest)
returns delivery.digest language plpgsql as $$
declare j delivery.snapshot; consent_hash delivery.digest; included jsonb;
begin
  perform from delivery.stream for update;
  select a.* into j from delivery.stageable a where a.id=k and a.artifact=bundle;
  if not found or result is null then raise exception 'stale stage'; end if;
  included := delivery.members_through(k);
  if included is null then raise exception 'empty release'; end if;
  select encode(sha256(convert_to(jsonb_build_array('maia.city/live',k,j.base,j.candidate,
    j.policy,j.manifest,j.artifact,j.proof,j.verdicts,result,included)::text,'UTF8')),'hex')
    into consent_hash;
  insert into delivery.release(snapshot,staged,consent,members) values(k,result,consent_hash,included)
    on conflict(snapshot) do nothing;
  if not exists(select from delivery.release where snapshot=k and consent=consent_hash and members=included)
    then raise exception 'stage evidence changed'; end if;
  return consent_hash;
end $$;

-- Pending, board and authorization share one definition of what can be signed.
create view delivery.pending as
select r.* from delivery.release r join delivery.stageable j on j.id=r.snapshot
where r.receipt is null and r.members is not null;

create or replace function delivery.authorize(k bigint, approved delivery.digest, signature delivery.digest)
returns void language plpgsql as $$
begin
  perform from delivery.stream for update;
  if signature is null or not exists(select from delivery.pending where snapshot=k)
    then raise exception 'stale release'; end if;
  -- Recompute the exact signed bytes. No change to a previous batch can slip through.
  perform delivery.stage(k,j.artifact,r.staged)
    from delivery.snapshot j join delivery.release r on r.snapshot=j.id where j.id=k;
  update delivery.release set receipt=signature where snapshot=k and consent=approved and receipt is null;
  if not found then raise exception 'consent mismatch'; end if;
end $$;

-- A signed build can finish while the verifier works ahead. No unsigned or older
-- build can advance Live, and a policy change invalidates the deployment.
create or replace function delivery.observe(k bigint, tip delivery.oid40, bundle delivery.digest, health delivery.digest)
returns void language plpgsql as $$
begin
  perform from delivery.stream for update;
  update delivery.release r set observed=health from delivery.snapshot j, delivery.stream s
    where r.snapshot=k and j.id=k and j.candidate=tip and j.artifact=bundle and health is not null
      and j.policy=s.policy and j.state='green' and r.members=delivery.members_through(k)
      and r.receipt is not null and r.observed is null
      and not exists(select from delivery.release where snapshot>k and receipt is not null);
  if not found then raise exception 'unexpected deployment'; end if;
end $$;

create or replace view delivery.board as
with progress as (
  select max(snapshot) filter(where observed is not null) as live,
    max(snapshot) filter(where receipt is not null) as signed,
    (select snapshot from delivery.pending) as staged
    from delivery.release
)
select c.intent,c.head,c.id,c.state,c.needs,
 case when j.id<=p.live then 'live'
      when j.id<=p.signed then 'deploying'
      when j.id<=p.staged then 'ready to sign'
      when c.state in ('checking','verified') then 'verifying'
      else 'building' end as phase, j.id as verified_snapshot
from delivery.change c cross join progress p left join delivery.snapshot j on
  j.state='green' and c.id=any(j.members) and c.id<>all(j.conflicts)
where c.state<>'superseded';
