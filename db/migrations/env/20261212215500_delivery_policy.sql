-- Only a trusted operator may stage a request. Live requires a fresh owner
-- assertion before changing the stream. Superseded challenges cannot be reused.
create table delivery.policy_request (
 id uuid primary key default gen_random_uuid(),
 intent uuid, base delivery.oid40 not null, runner delivery.oid40 not null,
 policy delivery.digest not null references delivery.policy,
 previous delivery.digest references delivery.policy,
 predecessor uuid references delivery.policy_request,
 rollback uuid references delivery.policy_request,
 changes jsonb not null, requested_at timestamptz not null default clock_timestamp(),
 cancelled_at timestamptz, nonce text, challenge text, challenge_user text,
 challenge_expires timestamptz, signed_by text, credential_id text, assertion jsonb,
 signed_at timestamptz, signed_payload jsonb, receipt delivery.digest unique,
 check ((intent is null) <> (rollback is null)),
 check ((signed_at is null) = (receipt is null))
);
create unique index pending_policy on delivery.policy_request ((true))
 where cancelled_at is null and signed_at is null;

create function delivery.policy_changes(i uuid) returns jsonb language plpgsql as $$
begin
 return (select coalesce(jsonb_agg(jsonb_build_object(
   'id',g.id,'name','G-'||g.seq,'before',case when g.state='active' then g.def_hash end,
   'after',c.def_hash) order by g.seq),'[]'::jsonb)
 from gate_change c join gate g on c.gate_id=g.id
 where c.intent_id=i and c.applied_at is null);
end $$;

create function delivery.request_policy(i uuid,b delivery.oid40,r delivery.oid40,
 p delivery.digest,undo uuid) returns uuid language plpgsql as $$
declare s delivery.stream; prior delivery.policy_request; delta jsonb; k uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended('delivery.policy',0));
 select * into s from delivery.stream for update;
 select * into prior from delivery.policy_request where signed_at is not null
 order by signed_at desc limit 1;
 if s.verified is not null and (s.verified<>b or s.policy is distinct from prior.policy
    or s.runner is distinct from prior.runner or s.active is not null)
    or (s.verified is null and prior.id is not null) then raise exception 'stale policy base'; end if;
 if undo is not null then
   if prior.base is distinct from b or prior.predecessor is distinct from undo or not exists(
     select from delivery.policy_request where id=undo and base=b and policy=p and runner=r and receipt is not null
   ) then raise exception 'invalid rollback'; end if;
   select coalesce(jsonb_agg(item || jsonb_build_object('before',item->'after','after',item->'before') order by n),'[]'::jsonb)
   into delta from jsonb_array_elements(prior.changes) with ordinality as x(item,n);
 else
   if not exists(select from intent where id=i) then raise exception 'missing policy intent'; end if;
   delta:=delivery.policy_changes(i);
 end if;
 update delivery.policy_request set cancelled_at=clock_timestamp()
 where signed_at is null and cancelled_at is null;
 insert into delivery.policy_request(intent,base,runner,policy,previous,predecessor,rollback,changes)
 values(i,b,r,p,s.policy,prior.id,undo,delta) returning id into k;
 return k;
end $$;
revoke all on delivery.policy_request from public;
revoke execute on function delivery.policy_changes(uuid),
 delivery.request_policy(uuid,delivery.oid40,delivery.oid40,delivery.digest,uuid) from public;
