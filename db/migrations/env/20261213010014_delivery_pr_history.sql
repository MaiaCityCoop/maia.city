-- intent_pr_unique serializes a competing link with the transaction changing
-- the original PR. Check history AFTER that index wait, with a fresh snapshot.
-- pr_chain is appended by the replacement before it updates intent.pr_number.
create index historical_pr_numbers on delivery.change using gin(pr_chain)
  where cardinality(pr_chain)>0;

create function delivery.reserve_pr_history() returns trigger language plpgsql as $$
begin
  if current_setting('transaction_isolation') not in ('read committed','read uncommitted')
    then raise exception 'PR ownership requires a fresh snapshot'; end if;
  if exists (select from delivery.change c where cardinality(c.pr_chain)>0
    and c.pr_chain @> array[new.pr_number] and c.intent<>new.id)
    then raise exception 'PR belongs to another intent' using errcode='23505'; end if;
  return new;
end $$;

create trigger reserve_pr_history after insert or update of pr_number on public.intent
  for each row when (new.pr_number is not null) execute function delivery.reserve_pr_history();

-- Refuse installation over conflicting existing history.
do $$
begin
  if exists (
    select pr from (
      select id as owner,pr_number as pr from public.intent where pr_number is not null
      union all select intent,unnest(pr_chain) from delivery.change
    ) links group by pr having count(distinct owner)>1
  ) then raise exception 'Conflicting PR ownership'; end if;
end $$;
