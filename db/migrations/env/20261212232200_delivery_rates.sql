-- Delivery event times belong to Live. Do not invent dates for historical rows.
alter table delivery.change add column admitted_at timestamptz;
alter table delivery.change alter column admitted_at set default clock_timestamp();
alter table delivery.snapshot add column finished_at timestamptz;
alter table delivery.release add column observed_at timestamptz;

create function delivery.stamp_finish() returns trigger language plpgsql as $$
begin
  new.finished_at := clock_timestamp();
  return new;
end $$;
create trigger stamp_finish before update of state on delivery.snapshot
  for each row when (old.state='active' and new.state<>'active')
  execute function delivery.stamp_finish();

create function delivery.stamp_observation() returns trigger language plpgsql as $$
begin
  new.observed_at := clock_timestamp();
  return new;
end $$;
create trigger stamp_observation before update of observed on delivery.release
  for each row when (old.observed is null and new.observed is not null)
  execute function delivery.stamp_observation();

-- One release can cover several snapshots. Count its immutable membership once.
create function delivery.rates(lo timestamptz, hi timestamptz)
returns table(admitted int, verified int, observed int, releases int, conflicts int, failed int, expired int)
language sql stable as $$
 with jobs as (
   select state,members,conflicts from delivery.snapshot where finished_at>=lo and finished_at<hi
 ), shipped as (
   select members from delivery.release where observed_at>=lo and observed_at<hi and observed is not null
 )
 select (select count(*)::int from delivery.change where admitted_at>=lo and admitted_at<hi),
   (select count(distinct m)::int from jobs j cross join lateral unnest(j.members) m
      where j.state='green' and m<>all(j.conflicts)),
   (select count(distinct member->>'id')::int from shipped cross join lateral jsonb_array_elements(members) member),
   (select count(*)::int from shipped),
   coalesce(sum(cardinality(j.conflicts)),0)::int,
   count(*) filter(where j.state='red')::int,
   count(*) filter(where j.state='expired')::int
 from jobs j
 having exists(select from delivery.stream)
$$;
revoke execute on function delivery.rates(timestamptz,timestamptz) from public;
