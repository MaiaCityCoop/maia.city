-- A verified dependency must identify a conflict-free green snapshot.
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
