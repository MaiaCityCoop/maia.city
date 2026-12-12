import type { Pool } from 'pg';

type Pins = {
	snapshot: string;
	candidate: string;
	manifest: string;
	artifact: string;
	verifier: string;
};
type Status = {
	stream: { verified: string; runner: string; policy: string } | null;
	stageable: Pins | null;
	signed: Pins | null;
	blockers: {
		active: string | null;
		queued: number;
		unobserved: number;
		legacyReleases: number;
		legacyEffects: number;
	};
};

// Probe the catalog first so the same command works before installation.
// Both triggers must still enforce the cutover on ordinary writes.
const readiness = `
 select not exists (
   select from unnest(array['delivery.stream','delivery.snapshot','delivery.policy',
     'delivery.obligation','delivery.change','delivery.release','delivery.board',
     'delivery.stageable','delivery.pending','delivery.stage_evidence',
     'delivery.policy_request','public.release','public.forge_outbox']) t
   where to_regclass(t) is null
 ) and exists (
   select from pg_attribute where attrelid=to_regclass('delivery.board')
     and attname='verified_snapshot' and not attisdropped
 ) and not exists (
   select from unnest(array['admit','take','compose','assign','finish','stage',
     'authorize','observe','members_through','legacy_effect','policy_changes','request_policy','rates']) f
   where to_regproc('delivery.' || f) is null
 ) and (select count(*)=2 from pg_trigger
   where tgenabled in ('O','A') and tgfoid=to_regproc('delivery.fence_effects')
   and ((tgrelid=to_regclass('delivery.stream') and tgname='activate_delivery')
     or (tgrelid=to_regclass('public.forge_outbox') and tgname='fence_delivery'))) as installed`;

// One snapshot of public identifiers and queue counts. These hints never
// authorize deployment. Keep signatures, assertions and outbox bodies private.
export async function inspect(db: Pool) {
	const {
		rows: [{ installed }]
	} = await db.query<{ installed: boolean }>(readiness);
	if (!installed)
		return { installed: false, stream: null, stageable: null, signed: null, blockers: null };
	const {
		rows: [status]
	} = await db.query<Status>(`
 with pins as (
   select j.id, jsonb_build_object('snapshot',j.id::text,'candidate',j.candidate,
    'manifest',j.manifest,'artifact',j.artifact,'verifier',j.run_id) as data
   from delivery.snapshot j join delivery.stream s on s.policy=j.policy and s.runner=j.runner_sha
   where j.state='green' and j.attempt='1' and j.requested_at is not null and j.run_id is not null
     and not exists(select from public.release where state='pending')
 )
 select (select jsonb_build_object('verified',verified,'runner',runner,'policy',policy) from delivery.stream) as stream,
 (select data from pins p join delivery.stageable j using(id)
   where not exists(select from delivery.release where snapshot=p.id)) as stageable,
 (select data from pins p join delivery.release r on r.snapshot=p.id
   where r.receipt is not null and r.signed_at is not null and r.observed is null) as signed,
 jsonb_build_object('active',(select active::text from delivery.stream),
   'queued',(select count(*) from delivery.change where state in ('ready','checking')),
   'unobserved',(select count(*) from delivery.snapshot where state='green' and
     id>coalesce((select max(snapshot) from delivery.release where observed is not null),0)),
   'legacyReleases',(select count(*) from public.release where state='pending'),
   'legacyEffects',(select count(*) from public.forge_outbox w where w.sent_at is null and delivery.legacy_effect(w))) as blockers`);
	return { installed: true, ...status };
}
