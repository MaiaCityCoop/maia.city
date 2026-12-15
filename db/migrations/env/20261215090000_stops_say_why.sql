-- I-484: every stop names its real reason. A change live refused (its checks or its tree break a
-- rule) is 'refused' with the rule in words, not a merge conflict. Red browser tests or CI of a run
-- make the snapshot red like a red verdict, not a lost run.
alter table delivery.change add column if not exists reason text;
alter table delivery.change drop constraint if exists change_state_check;
alter table delivery.change add constraint change_state_check check(state in
  ('ready','checking','conflict','refused','failed','verified','superseded','paused'));

-- A new head replaces a refused one like any other that stopped.
create or replace function delivery.admit(i uuid,h delivery.oid40,r delivery.digest,d bigint[] default '{}')
returns bigint language plpgsql as $$
declare k bigint;
begin
  if d is null or exists(select from unnest(d) n where not exists(
      select from delivery.change where id=n and intent<>i and state<>'superseded'))
    then raise exception 'invalid prerequisite'; end if;
  select id into k from delivery.change where intent=i and head=h and review=r and needs=d
    and state<>'superseded';
  if found then return k; end if;
  update delivery.change set state='superseded' where intent=i and state in ('failed','conflict','refused','paused','ready');
  insert into delivery.change(intent,head,review,needs) values(i,h,r,d) returning id into k;
  return k;
end $$;

-- Called only after Live checked the reporting job is the one assigned to this lease. No readings,
-- no proof: the snapshot is red, a single member failed and a group halves, as for a red verdict.
create or replace function delivery.quality_red(k bigint)
returns void language plpgsql as $$
declare job delivery.snapshot; size int;
begin
  select j.* into strict job from delivery.stream s join delivery.snapshot j on j.id=s.active
    where j.id=k and j.state='active' and j.base=s.verified and j.run_id is not null
    and j.deadline>clock_timestamp() for update of s;
  size := cardinality(job.members)-cardinality(job.conflicts);
  update delivery.snapshot set state='red' where id=k;
  update delivery.change set state=case when size=1 then 'failed' else 'ready' end,
    width=greatest(1,size/2),turn=default
    where id=any(job.members) and state='checking';
  update delivery.stream set active=null;
end $$;
revoke execute on function delivery.quality_red(bigint) from public;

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
      else 'building' end as phase, j.id as verified_snapshot, c.reason
from delivery.change c cross join progress p left join delivery.snapshot j on
  j.state='green' and c.id=any(j.members) and c.id<>all(j.conflicts)
where c.state<>'superseded';
