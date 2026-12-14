-- I-467. A snapshot is judged by its own set of checks. stream.policy is the set in force on live:
-- only an observed release (here) or a signed delivery tool moves it.
create or replace function delivery.finish(k bigint, tip delivery.oid40, m delivery.digest,
  evidence delivery.digest, bundle delivery.digest, results jsonb, measurements jsonb)
returns void language plpgsql as $$
declare job delivery.snapshot; size int; checks text[]; passed boolean;
begin
  select j.* into strict job from delivery.stream s join delivery.snapshot j on j.id=s.active
    where j.id=k and j.state='active' and j.base=s.verified
    and j.candidate=tip and j.manifest=m and j.deadline>clock_timestamp()
    and evidence is not null and j.run_id is not null and bundle is not null
    and jsonb_typeof(measurements)='array' for update of s;
  select (required || job.extra)::text[] into strict checks from delivery.policy where digest=job.policy;
  if jsonb_typeof(results) is distinct from 'object' or not (results ?& checks)
    or results - checks <> '{}'::jsonb
    or exists(select from jsonb_each(results) where jsonb_typeof(value)<>'boolean')
    then raise exception 'incomplete or unexpected verdicts'; end if;
  select bool_and(value='true'::jsonb) into passed from jsonb_each(results);
  size := cardinality(job.members)-cardinality(job.conflicts);
  update delivery.snapshot set readings=measurements,proof=evidence,verdicts=results,artifact=bundle,state=case when passed then 'green' else 'red' end where id=k;
  update delivery.change set state=case when passed then 'verified' when size=1 then 'failed' else 'ready' end,
    width=greatest(1,size/2),turn=default
    where id=any(job.members) and state='checking';
  update delivery.stream set active=null, verified=case when passed then tip else verified end;
end $$;

-- Only the newest verified tip goes to next.
create or replace view delivery.stageable as
select j.*
from delivery.stream s join delivery.snapshot j on j.candidate=s.verified and j.state='green'
where not exists(select from delivery.snapshot newer where newer.state='green' and newer.id>j.id)
  and not exists(select from delivery.release r where r.receipt is not null
                 and (r.observed is null or r.snapshot>=j.id));

-- The set in force and the observation change in one transaction, or neither does.
create or replace function delivery.observe(k bigint, tip delivery.oid40, bundle delivery.digest, health delivery.digest)
returns void language plpgsql as $$
declare covered jsonb;
begin
  select members into covered from delivery.release
    where snapshot=k and receipt is not null and observed is null;
  if covered is null then raise exception 'unexpected deployment'; end if;
  perform delivery.end_claims(covered);
  perform from delivery.stream for update;
  update delivery.release r set observed=health from delivery.snapshot j
    where r.snapshot=k and j.id=k and j.candidate=tip and j.artifact=bundle and health is not null
      and j.state='green' and r.members=covered and covered=delivery.members_through(k)
      and r.receipt is not null and r.observed is null
      and not exists(select from delivery.release where snapshot>k and receipt is not null);
  if not found then raise exception 'unexpected deployment'; end if;
  update delivery.stream set policy=(select policy from delivery.snapshot where id=k);
end $$;

-- What was proven on next stays signable until a newer snapshot is itself proven on next. A newer
-- verification alone takes nothing away: the signature covers this archive and these members.
create or replace view delivery.pending as
select r.snapshot,r.staged,r.consent,r.receipt,r.observed,r.members
from delivery.release r join delivery.snapshot j on j.id=r.snapshot and j.state='green'
where r.receipt is null and r.members is not null
  and not exists(select from delivery.release n join delivery.snapshot g on g.id=n.snapshot
                 where n.snapshot>r.snapshot and g.state='green')
  and not exists(select from delivery.release d where d.receipt is not null
                 and (d.observed is null or d.snapshot>=r.snapshot));

create or replace function delivery.authorize(k bigint, approved delivery.digest, signature delivery.digest)
returns void language plpgsql as $$
begin
  perform from delivery.stream for update;
  if signature is null or not exists(select from delivery.pending where snapshot=k)
    then raise exception 'stale release'; end if;
  -- Recompute the exact signed bytes. No change to a previous batch can slip through.
  update delivery.release r set receipt=signature from delivery.snapshot j
    where r.snapshot=k and j.id=k and r.receipt is null and r.consent=approved
      and r.members=delivery.members_through(k)
      and r.consent=encode(sha256(convert_to(jsonb_build_array('maia.city/live',k,j.base,j.candidate,
        j.policy,j.manifest,j.artifact,j.proof,j.verdicts,r.staged,r.members)::text,'UTF8')),'hex');
  if not found then raise exception 'consent mismatch'; end if;
end $$;
