-- I-467. By hand, only with the owner's word, and only for the state delivery/README.md names ("When
-- a verified snapshot can never be released"): a green snapshot that cannot be released holds the
-- verified tip, so neither a new delivery tool nor the repair can get past it.
--
-- It takes every unsigned, unobserved snapshot out of the verified chain and puts the tip back on the
-- last observed release. It changes nothing that live serves, no check in force, no signature and no
-- history of a release. Run the whole file in one go: it is one transaction and changes all or nothing.
--
-- Before: read the two lists it prints. After: "verified" is the candidate of the last observed
-- release and "waiting" is 0 everywhere. Then sign the repaired tool and submit the intents again.
begin;
set local lock_timeout = '5s';

do $$
declare s delivery.stream; last record; step record; tip text;
begin
  select * into s from delivery.stream for update;
  if not found then raise exception 'no stream'; end if;
  lock table delivery.snapshot, delivery.change, delivery.release in share row exclusive mode;
  if s.active is not null then
    raise exception 'snapshot % is being verified: wait until it ended', s.active; end if;
  if exists(select from delivery.release where receipt is not null and observed is null) then
    raise exception 'a signed release is not observed yet: finish or observe it first'; end if;
  select j.id, j.candidate, j.policy into last from delivery.release r
    join delivery.snapshot j on j.id=r.snapshot where r.observed is not null order by r.snapshot desc limit 1;
  if not found then raise exception 'no observed release to go back to'; end if;
  if s.policy is distinct from last.policy and not exists(select from delivery.policy_request q
      where q.signed_at is not null and q.policy=s.policy) then
    raise exception 'the set in force belongs to no signed release or tool'; end if;
  -- Each snapshot must stand on the one before it, down to the last release: no gap is guessed over.
  tip := last.candidate;
  for step in select id, base, candidate from delivery.snapshot where state='green' and id>last.id order by id loop
    if step.base<>tip then raise exception 'snapshot % does not stand on the one before it', step.id; end if;
    tip := step.candidate;
  end loop;
  if tip=last.candidate then raise exception 'nothing to take out'; end if;
  if tip<>s.verified then raise exception 'the verified tip is not the newest snapshot'; end if;

  -- What was verified in them, and what still waits, must be submitted again: the repaired tool
  -- refuses a commit that does not contain it. What is live already is not touched.
  update delivery.change c set state='failed' where c.state='ready'
    or (c.state='verified' and exists(select from delivery.snapshot j where j.state='green' and j.id>last.id
      and c.id=any(j.members) and c.id<>all(j.conflicts)));
  update delivery.snapshot set state='expired' where state='green' and id>last.id;
  update delivery.stream set verified=last.candidate;
end $$;

select 'taken out' as what, j.id::text as snapshot, j.candidate, (select string_agg('I-'||i.seq, ', ' order by i.seq)
  from delivery.change c join public.intent i on i.id=c.intent where c.id=any(j.members)) as intents
from delivery.snapshot j where j.state='expired'
  and j.proof is not null and j.id>(select max(snapshot) from delivery.release where observed is not null)
order by j.id;
select s.verified, j.candidate as last_observed, s.verified=j.candidate as right_tip, s.runner, s.policy,
  (select count(*) from delivery.change where state in ('ready','checking')) as waiting_changes,
  (select count(*) from delivery.snapshot where state='green' and id>j.id) as waiting_snapshots
from delivery.stream s cross join lateral (select g.id, g.candidate from delivery.release r
  join delivery.snapshot g on g.id=r.snapshot where r.observed is not null order by r.snapshot desc limit 1) j;
commit;
