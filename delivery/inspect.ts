import type { Pool } from 'pg';

type Pins = {
	snapshot: string;
	candidate: string;
	manifest: string;
	artifact: string;
	verifier: string;
};
type Status = {
	policyReceipt: { request: string; base: string; signedAt: string; receipt: string } | null;
	stream: { verified: string; runner: string; policy: string } | null;
	stageable: Pins | null;
	signed: Pins | null;
	blockers: {
		active: string | null;
		queued: number;
		unobserved: number;
		legacyReleases: number;
		legacyEffects: number;
		legacyChecks: number;
		legacyMessages: number;
		workerRequests: number;
		workerReceipts: number;
		legacyPr: number;
		stalePr: number;
		uncertainPr: number;
		pendingPr: number;
		uncertainDispatch: number;
		staleDispatch: number;
		awaitingReceipt: string | null;
	};
};

// Probe the catalog first so the same command works before installation.
// Require both outbox fences and the row-level AFTER INSERT OR UPDATE OF pr_number guard (21).
const readiness = `
 select not exists (
   select from unnest(array['delivery.stream','delivery.snapshot','delivery.policy',
     'delivery.obligation','delivery.change','delivery.release','delivery.board',
     'delivery.stageable','delivery.pending','delivery.stage_evidence',
     'delivery.superseded_consent','delivery.policy_request','public.release','public.claim','public.forge_outbox','public.actor_message']) t
   where to_regclass(t) is null
 ) and (select count(*)=3 from pg_attribute where attrelid=to_regclass('delivery.change')
   and attname in ('admitted_review_id','refreshed_review','review_epoch') and not attisdropped
 ) and exists (
   select from pg_attribute a join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
   where a.attrelid=to_regclass('delivery.change') and a.attname='pr_chain' and not a.attisdropped
     and a.atttypid='integer[]'::regtype and a.attnotnull
     and pg_get_expr(d.adbin,d.adrelid)=$default$'{}'::integer[]$default$
 ) and exists (
   select from pg_attribute a join pg_index i on i.indrelid=a.attrelid and i.indkey[0]=a.attnum
     join pg_trigger t on t.tgrelid=a.attrelid
   where a.attrelid=to_regclass('public.intent') and a.attname='pr_number' and not a.attisdropped
     and i.indexrelid=to_regclass('public.intent_pr_unique') and i.indisunique and i.indisvalid
     and i.indnkeyatts=1 and pg_get_expr(i.indpred,i.indrelid)='(pr_number IS NOT NULL)'
     and t.tgname='reserve_pr_history' and t.tgfoid=to_regproc('delivery.reserve_pr_history')
     and t.tgenabled in ('O','A') and t.tgtype=21 and t.tgattr::text=a.attnum::text
 ) and (
   -- A surviving second unique key index can still merge a fresh PR into a stale row.
   select count(*)=1 and bool_and(i.indexrelid=to_regclass('public.forge_outbox_pending')
     and i.indisvalid and i.indisready and i.indimmediate and i.indpred is not null
     and pg_get_expr(i.indpred,i.indrelid)=(
       $pending$((sent_at IS NULL) AND ((kind <> 'pr'::text) OR (error IS DISTINCT FROM 'stale_before_send'::text)$pending$ ||
       $pending$ OR ((body ->> 'intent'::text) IS NULL) OR ((body ->> 'holder'::text) IS NULL)$pending$ ||
       $pending$ OR ((body ->> 'token'::text) IS NULL) OR (parked_at IS NULL) OR (task IS NOT NULL)))$pending$))
   from pg_attribute a join pg_index i on i.indrelid=a.attrelid and i.indkey[0]=a.attnum
   where a.attrelid=to_regclass('public.forge_outbox') and a.attname='key' and not a.attisdropped
     and i.indisunique and i.indnkeyatts=1 and i.indislive
 ) and exists (
   select from pg_attribute where attrelid=to_regclass('delivery.board')
     and attname='verified_snapshot' and not attisdropped
 ) and to_regprocedure('delivery.take(bigint,bigint)') is not null and exists (
   select from pg_attribute where attrelid=to_regclass('delivery.snapshot')
     and attname='isolated' and atttypid='bigint'::regtype and not attisdropped
 ) and exists (
   select from pg_attribute where attrelid=to_regclass('delivery.snapshot')
     and attname='unavailable' and atttypid='bigint[]'::regtype and attnotnull and not attisdropped
 ) and exists (
   select from pg_proc where oid=to_regproc('delivery.compose') and pronargs=6 and proargtypes[5]='bigint[]'::regtype
 ) and not exists (
   select from unnest(array['admit','assign','finish','stage',
     'authorize','observe','members_through','valid_pr','legacy_effect','policy_changes','request_policy','rates','end_claims']) f
   where to_regproc('delivery.' || f) is null
 ) and (select count(*)=2 from pg_trigger
   where tgenabled in ('O','A') and tgfoid=to_regproc('delivery.fence_effects')
   and ((tgrelid=to_regclass('delivery.stream') and tgname='activate_delivery')
     or (tgrelid=to_regclass('public.forge_outbox') and tgname='fence_delivery'))) and (select count(*)=2 from pg_trigger where tgenabled in ('O','A')
    and ((tgrelid=to_regclass('delivery.snapshot') and tgname='stamp_finish' and tgfoid=to_regproc('delivery.stamp_finish'))
      or (tgrelid=to_regclass('delivery.release') and tgname='stamp_observation' and tgfoid=to_regproc('delivery.stamp_observation')))) as installed`;

// One snapshot of public identifiers and queue counts. These hints never
// authorize deployment. Keep signatures, assertions and outbox bodies private.
export async function inspect(db: Pool) {
	const {
		rows: [{ installed }]
	} = await db.query<{ installed: boolean }>(readiness);
	if (!installed)
		return {
			installed: false,
			stream: null,
			policyReceipt: null,
			stageable: null,
			signed: null,
			blockers: null
		};
	const {
		rows: [status]
	} = await db.query<Status>(`
 with unsent as (
   select w.*, delivery.legacy_effect(w) as legacy, (w.kind='pr' and not delivery.valid_pr(w)) as legacy_pr, (adapter='claudeTasks' or kind='fire' or body->>'kind'='fire') as worker
   from public.forge_outbox w where sent_at is null
 ), latest as (
   -- Match after selecting the last signature so older approvals cannot mask drift.
   select id,base,runner,policy,signed_at,receipt,cancelled_at,count(*) over() as signatures
   from delivery.policy_request where signed_at=(select max(signed_at) from delivery.policy_request)
 ), pins as (
   select j.id, jsonb_build_object('snapshot',j.id::text,'candidate',j.candidate,
    'manifest',j.manifest,'artifact',j.artifact,'verifier',j.run_id) as data
   from delivery.snapshot j join delivery.stream s on s.policy=j.policy and s.runner=j.runner_sha
   where j.state='green' and j.attempt='1' and j.requested_at is not null and j.run_id is not null
     and not exists(select from public.release where state='pending')
 )
 select (select jsonb_build_object('verified',verified,'runner',runner,'policy',policy) from delivery.stream) as stream,
 (select jsonb_build_object('request',r.id,'base',r.base,'signedAt',r.signed_at,'receipt',r.receipt)
   from latest r join delivery.stream s using(runner,policy)
   where r.signatures=1 and r.receipt is not null and r.cancelled_at is null) as "policyReceipt",
 (select data from pins p join delivery.stageable j using(id)
   where not exists(select from delivery.release where snapshot=p.id)) as stageable,
 (select data from pins p join delivery.release r on r.snapshot=p.id
   where r.receipt is not null and r.signed_at is not null and r.observed is null) as signed,
 jsonb_build_object('active',(select active::text from delivery.stream),
   'queued',(select count(*) from delivery.change where state in ('ready','checking')),
   'unobserved',(select count(*) from delivery.snapshot where state='green' and
     id>coalesce((select max(snapshot) from delivery.release where observed is not null),0)),
   'legacyReleases',(select count(*) from public.release where state='pending'),
   'legacyMessages',(select count(*) from public.actor_message where handled_at is null and kind in ('intent','pipeline','pr','nightly')),
   'workerRequests',(select count(*) from unsent where worker and task is null),
   'workerReceipts',(select count(*) from unsent where worker and task is not null),
   'awaitingReceipt',(select id::text from delivery.snapshot j join delivery.stream s on j.id=s.active where requested_at is not null and run_id is null),
   'uncertainDispatch',(select count(*) from unsent where kind='dispatch' and error like 'unconfirmed%'),
   'staleDispatch',(select count(*) from unsent where kind='dispatch' and error='stale_before_send'),
   'legacyPr',(select count(*) from unsent where legacy_pr),
   'stalePr',(select count(*) from unsent where kind='pr' and not legacy_pr and error='stale_before_send'),
   'uncertainPr',(select count(*) from unsent where kind='pr' and not legacy_pr and error like 'unconfirmed%'),
   'pendingPr',(select count(*) from unsent where kind='pr' and not legacy_pr and error is distinct from 'stale_before_send' and coalesce(error,'') not like 'unconfirmed%'),
   'legacyChecks',(select count(*) from unsent where legacy and (kind='check' or body->>'kind'='check')),
   'legacyEffects',(select count(*) from unsent where legacy)) as blockers`);
	return { installed: true, ...status };
}

export function requirePolicyWindow(status: Awaited<ReturnType<typeof inspect>>) {
	const b = status.blockers;
	if (
		!b ||
		b.legacyReleases ||
		b.active ||
		b.queued ||
		b.unobserved ||
		(!status.stream && b.legacyEffects)
	)
		throw Error('Reconcile delivery blockers before requesting a policy signature');
}
