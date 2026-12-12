import { snapshotsActive } from './delivery';
import { stageReport } from './snapshot';
import { digest } from '../gates';
import { appendTrace } from './intents';
import { OpError, type OpContext, one } from './registry';
import type { Shown } from './release-review';

type Snapshot = {
	id: string;
	snapshot: string;
	candidate: string;
	manifest: string;
	verifier: string;
	artifact: string;
	policy: string;
	staged: string;
	consent: string;
	stage: Record<string, unknown> | null;
	challenge: string | null;
	challenge_user: string | null;
	challenge_expires: string | null;
	nonce: string | null;
	members: { intent: string; head: string }[];
};

export async function pendingSnapshot(ctx: OpContext, id?: string) {
	if (!(await snapshotsActive(ctx, !!id))) return null;
	if ((await ctx.db.query("SELECT id FROM release WHERE state='pending' LIMIT 1")).length)
		throw new OpError(400, 'ambiguous_release');
	const [r] = await ctx.db
		.query<Snapshot>(`SELECT r.id,r.snapshot::text,j.candidate,j.manifest,j.artifact,j.policy,j.run_id AS verifier,
r.staged,r.consent,r.members,r.challenge,r.challenge_user,r.challenge_expires,r.nonce,
CASE WHEN e.snapshot IS NOT NULL THEN jsonb_build_object('run_id', e.run_id,'attempt',e.attempt,
'runner_sha',e.runner_sha,'evidence',e.evidence,'details',e.details,'recorded_at',e.recorded_at) END AS stage
FROM delivery.pending p JOIN delivery.release r USING(snapshot)
JOIN delivery.snapshot j ON j.id=p.snapshot CROSS JOIN delivery.stream s
LEFT JOIN delivery.stage_evidence e ON e.snapshot=j.id AND e.run_id<>j.run_id AND e.attempt='1'
AND e.candidate=j.candidate AND e.manifest=j.manifest AND e.artifact=j.artifact
AND e.policy=j.policy AND e.runner_sha=s.runner AND e.evidence=r.staged`);
	if (!r || (id && r.id !== id)) return null;
	if (!r.stage) throw new OpError(400, 'stage_unattested');
	const { snapshot, candidate, manifest, artifact, verifier } = r;
	const { details, runner_sha, run_id, attempt } = r.stage;
	const report = stageReport.safeParse({
		snapshot,
		candidate,
		manifest,
		artifact,
		verifier,
		details
	});
	if (!report.success || digest('stage', [report.data, runner_sha, run_id, attempt]) !== r.staged)
		throw new OpError(400, 'stage_unattested');
	const intents = await ctx.db.query<Shown & { pending: boolean }>(
		`SELECT i.id,'I-' || i.seq AS name,i.title,j.base,m.head,i.pr_number,
EXISTS (SELECT 1 FROM gate_change WHERE intent_id=i.id AND applied_at IS NULL) AS pending,
(SELECT coalesce(json_agg(json_build_object('name','G-' || g.seq,'title',g.title,'def_hash',c.def_hash,
'prev_def_hash',c.prev_def_hash,'change',CASE WHEN c.def_hash IS NULL THEN 'retired'
WHEN c.prev_state='draft' THEN 'new' ELSE 'changed' END) ORDER BY g.seq),'[]')
FROM gate_change c JOIN gate g ON g.id=c.gate_id WHERE c.intent_id=i.id) AS gates
FROM jsonb_to_recordset($1::jsonb) AS m(intent uuid,head text,snapshot bigint)
JOIN delivery.snapshot j ON j.id=m.snapshot JOIN intent i ON i.id=m.intent ORDER BY i.seq`,
		[JSON.stringify(r.members)]
	);
	if (!intents.length || intents.length !== r.members.length || intents.some((i) => i.pending))
		throw new OpError(400, 'incomplete_release_review');
	const { challenge, challenge_user, challenge_expires, nonce, ...review } = r;
	const payload = { ...review, intents };
	const summary = { ...payload, name: 'S-' + r.snapshot, digest: digest('live-release', payload) };
	return { ...summary, challenge, challenge_user, challenge_expires, nonce, summary, payload };
}

export async function signSnapshot(
	ctx: OpContext,
	r: NonNullable<Awaited<ReturnType<typeof pendingSnapshot>>>,
	credential: string,
	response: Record<string, unknown>
) {
	const receipt = digest('live-signature', [r.digest, r.nonce, ctx.user.id, credential, response]);
	const { signed_at } = await one(
		ctx.db.query<{ signed_at: string }>(
			`UPDATE delivery.release SET challenge=NULL,
signed_by=$2,signer_name=$3,credential_id=$4,assertion=$5,signed_at=clock_timestamp(),signed_payload=$7
WHERE id=$1 AND receipt IS NULL AND challenge=$6 AND challenge_user=$2
AND challenge_expires>clock_timestamp() RETURNING signed_at`,
			[
				r.id,
				ctx.user.id,
				ctx.user.name,
				credential,
				JSON.stringify(response),
				r.challenge,
				JSON.stringify(r.payload)
			]
		),
		'no_challenge'
	);
	await ctx.db.query('SELECT delivery.authorize($1,$2,$3)', [r.snapshot, r.consent, receipt]);
	await appendTrace(ctx, {
		about: r.members.map((m) => m.intent),
		kind: 'decided',
		title: 'Signed for live by ' + ctx.user.name + ' (' + r.name + ')',
		description: 'Passkey consent for ' + r.candidate + ' and artifact ' + r.artifact,
		summary:
			'Signed review ' + r.digest + ' with receipt ' + receipt + '. Deployment observation pending.'
	});
	return {
		release: r.id,
		snapshot: r.snapshot,
		candidate: r.candidate,
		signed_by: ctx.user.name,
		signed_at,
		receipt
	};
}
