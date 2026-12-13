-- I-439. Live owns delivery as soon as the singleton stream exists. An old
-- scheduler, webhook or previously deployed outbox drain gets the same answer.
create function delivery.legacy_effect(w forge_outbox) returns boolean language sql immutable as $$
  select case
    when w.adapter='claudeTasks' or w.body->>'kind'='fire' then true
    when w.adapter='github' or w.body->>'kind' in
      ('check','automerge','heal','survey','revert','dispatch','pr') then
      not coalesce(w.adapter='github' and w.body->>'kind'=w.kind and (
        (w.kind='pr' and w.key='pr:'||(w.body->>'branch')
         and w.body->>'branch' not in ('main','next','live',''))
        or (w.kind='dispatch' and w.key='snapshot:'||(w.body->>'snapshot')
         and w.body->>'snapshot' ~ '^[1-9][0-9]{0,18}$'
         and w.body=jsonb_build_object('kind','dispatch','snapshot',w.body->>'snapshot'))
      ),false)
    else false
  end
$$;

-- An outbox lease is an unsent row, even during network I/O. Parked, retrying
-- and leased effects must all be reconciled before the authority changes.
-- Only old writers share the transaction lock. No lock spans a new delivery.
create function delivery.fence_effects() returns trigger language plpgsql as $$
declare fence bigint := hashtextextended('delivery.cutover',0);
begin
  if tg_table_schema='delivery' then
    if not pg_try_advisory_xact_lock(fence) then raise exception 'legacy publisher busy'; end if;
    if exists(select from forge_outbox w where w.sent_at is null and delivery.legacy_effect(w))
      then raise exception 'legacy effects pending'; end if;
  elsif new.sent_at is null and delivery.legacy_effect(new) then
    perform pg_advisory_xact_lock_shared(fence);
    if exists(select from delivery.stream) then return null; end if;
  else
    return new;
  end if;
  -- The read following lock acquisition must see the latest committed owner.
  if current_setting('transaction_isolation') not in ('read committed','read uncommitted')
    then raise exception 'delivery ownership requires a fresh snapshot'; end if;
  return new;
end $$;

create trigger activate_delivery before insert on delivery.stream
  for each row execute function delivery.fence_effects();
create trigger fence_delivery before insert or update on forge_outbox
  for each row execute function delivery.fence_effects();
revoke execute on function delivery.legacy_effect(forge_outbox),delivery.fence_effects() from public;
