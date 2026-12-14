import { currentApprovals, REVIEW_MEMBERS, RELEASE_CONSENT } from './admission';
import { snapshotsActive } from './delivery';
import { stageReport } from './snapshot';
import { digest } from '../gates';
import { named, releaseChecks, type CheckChange } from './policy-plan';
import { appendTrace } from './trace';
import { OpError, type OpContext, one } from './registry';
import { BEFORE, type Shown } from './release-review';
import { DELIVERY_LIMIT_S } from './delivery-time';

type ReviewIntent = Shown & { pr_number: number; pr_chain: number[] };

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

type Previous = {
	receipt: string;
	signed_payload: { approvals?: string[]; supersedes?: string; basis: string; limit_s?: number };
	signed_by: string;
	credential_id: string;
	assertion: unknown;
	renewal: { challenge: string; nonce: string; expires: string } | null;
};

async function basisOf(ctx: OpContext, snapshot: string) {
	const [{ members }] = await ctx.db.query<{ members: Parameters<typeof currentApprovals>[1] }>(
		`select ${REVIEW_MEMBERS} as members`,
		[snapshot]
	);
	return { members, basis: digest('release-basis', members) };
}

export async function pendingSnapshot(
	ctx: OpContext,
	id?: string,
	renew = false,
	lockedApprovals?: string[]
) {
	if (!(await snapshotsActive(ctx, !!id))) return null;
	if ((await ctx.db.query("SELECT id FROM release WHERE state='pending' LIMIT 1")).length)
		throw new OpError(400, 'ambiguous_release');
	const LOCK_RELEASE = id ? 'for update of r' : '';
	const [r] = await ctx.db.query<Snapshot & Previous>(
		`SELECT r.receipt,r.signed_payload,r.signed_by,r.credential_id,r.assertion,r.renewal,r.id,r.snapshot::text,j.candidate,j.manifest,j.artifact,j.policy,j.run_id AS verifier,
r.staged,r.consent,r.members,r.challenge,r.challenge_user,r.challenge_expires,r.nonce,
CASE WHEN e.snapshot IS NOT NULL THEN jsonb_build_object('run_id', e.run_id,'attempt',e.attempt,
'runner_sha',e.runner_sha,'evidence',e.evidence,'details',e.details,'recorded_at',e.recorded_at) END AS stage
FROM delivery.release r JOIN delivery.snapshot j ON j.id=r.snapshot CROSS JOIN delivery.stream s
LEFT JOIN delivery.stage_evidence e ON e.snapshot=j.id AND e.run_id<>j.run_id AND e.attempt='1'
AND e.candidate=j.candidate AND e.manifest=j.manifest AND e.artifact=j.artifact
AND e.policy=j.policy AND e.runner_sha=s.runner AND e.evidence=r.staged
WHERE (not $1 and exists(select from delivery.pending where snapshot=j.id)) OR
 ($1 and r.receipt is not null and r.signed_at is not null and r.observed is null
 and ${RELEASE_CONSENT} and r.credential_id=r.assertion->>'id' and r.assertion->>'type'='public-key'
 and not exists(select from delivery.release where snapshot>j.id and receipt is not null)
 and r.effects='unused' and r.signed_by=$2 and r.challenge_user=$2 and r.challenge is null
 and r.members=delivery.members_through(j.id) and j.state='green' and j.runner_sha=s.runner)
${LOCK_RELEASE}`,
		[renew, ctx.user.id]
	);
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
	const intents = await ctx.db.query<ReviewIntent>(
		`SELECT i.id,'I-' || i.seq AS name,i.title,j.base,m.head,i.pr_number,revision.pr_chain,
(SELECT coalesce(json_agg(json_build_object('name','G-' || g.seq,'title',g.title,'def_hash',c.def_hash,
'prev_def_hash',${BEFORE.def_hash},'change',CASE WHEN c.def_hash IS NULL THEN 'retired'
WHEN ${BEFORE.state}='active' THEN 'changed' ELSE 'new' END) ORDER BY g.seq),'[]')
FROM gate_change c JOIN gate g ON g.id=c.gate_id WHERE c.intent_id=i.id) AS gates
FROM jsonb_to_recordset($1::jsonb) AS m(id bigint,intent uuid,head text,snapshot bigint)
JOIN delivery.change revision ON revision.id=m.id AND revision.intent=m.intent AND revision.head=m.head
JOIN delivery.snapshot j ON j.id=m.snapshot JOIN intent i ON i.id=m.intent ORDER BY i.seq`,
		[JSON.stringify(r.members)]
	);
	if (
		!intents.length ||
		intents.length !== r.members.length ||
		intents.some((i) => i.pr_chain.length > 0 && i.pr_chain.at(-1) !== i.pr_number)
	)
		throw new OpError(400, 'incomplete_release_review');
	const basis = await basisOf(ctx, snapshot);
	const checks = await named('incomplete_release_review', () => releaseChecks(ctx, snapshot));
	return prepareReview(ctx, r, intents, basis, checks, lockedApprovals);
}

async function prepareReview(
	ctx: OpContext,
	r: Snapshot & Previous,
	intents: ReviewIntent[],
	current: Awaited<ReturnType<typeof basisOf>>,
	checks: CheckChange[],
	lockedApprovals?: string[]
) {
	const {
		challenge,
		challenge_user,
		challenge_expires,
		nonce,
		receipt,
		signed_payload,
		signed_by,
		credential_id,
		assertion,
		renewal,
		...review
	} = r;
	// I-457: the limit this delivery is held to is part of what is signed. A renewal keeps its own.
	const limit_s = receipt ? signed_payload.limit_s : DELIVERY_LIMIT_S;
	const payload = {
		...review,
		intents,
		basis: current.basis,
		// I-467: every check this release changes, with what the old Security version said.
		...(checks.length ? { checks } : {}),
		...(limit_s ? { limit_s } : {})
	} as typeof review & {
		intents: typeof intents;
		basis: string;
		checks?: CheckChange[];
		supersedes?: string;
		approvals?: string[];
	};
	if (receipt) {
		// Exact prior consent, membership, dependency graph and staged bytes. Only review IDs may change.
		const { approvals: prior, supersedes: _, ...original } = signed_payload;
		if (
			digest('live-release', original) !== digest('live-release', payload) ||
			receipt !==
				digest('live-signature', [
					digest('live-release', signed_payload),
					nonce,
					signed_by,
					credential_id,
					assertion
				])
		)
			throw new OpError(400, 'stale_review');
		const approvals =
			lockedApprovals ?? (await currentApprovals(ctx.ports.forge, current.members, true));
		if (approvals.every((a, n) => a === (prior?.[n] ?? current.members?.[n].review))) return null;
		payload.approvals = approvals;
		payload.supersedes = receipt;
	}
	const summary = { ...payload, name: 'S-' + r.snapshot, digest: digest('live-release', payload) };
	return {
		...summary,
		reviewMembers: current.members,
		summary,
		payload,
		challenge_user,
		challenge: receipt ? (renewal?.challenge ?? null) : challenge,
		nonce: receipt ? (renewal?.nonce ?? null) : nonce,
		challenge_expires: receipt ? (renewal?.expires ?? null) : challenge_expires
	};
}

export async function signSnapshot(
	ctx: OpContext,
	r: NonNullable<Awaited<ReturnType<typeof pendingSnapshot>>>,
	credential: string,
	response: Record<string, unknown>
) {
	const receipt = digest('live-signature', [r.digest, r.nonce, ctx.user.id, credential, response]);
	if (r.supersedes) {
		// The release row is locked. The prior signature remains authoritative until this transaction commits.
		await one(
			ctx.db.query(
				`insert into delivery.superseded_consent(receipt,snapshot,evidence)
 select receipt,snapshot,to_jsonb(r)-'renewal' from delivery.release r where id=$1 and receipt=$2
 and effects='unused' and observed is null returning receipt`,
				[r.id, r.supersedes]
			),
			'deployment_started'
		);
	}
	const { signed_at } = await one(
		ctx.db.query<{ signed_at: string }>(
			`UPDATE delivery.release SET challenge=NULL,
signed_by=$2,signer_name=$3,credential_id=$4,assertion=$5,signed_at=clock_timestamp(),signed_payload=$7
 ,effects='unused',renewal=null,nonce=$8,receipt=case when receipt is null then null else $9 end
 WHERE id=$1 AND challenge_user=$2 AND observed is null AND (
 (receipt IS NULL AND $10::text is null AND challenge=$6 AND challenge_expires>clock_timestamp()) OR
 (receipt=$10 AND effects='unused' AND renewal->>'challenge'=$6 AND (renewal->>'expires')::timestamptz>clock_timestamp()))
 RETURNING signed_at`,
			[
				r.id,
				ctx.user.id,
				ctx.user.name,
				credential,
				JSON.stringify(response),
				r.challenge,
				JSON.stringify(r.payload),
				r.nonce,
				receipt,
				r.supersedes ?? null
			]
		),
		'no_challenge'
	);
	if (!r.supersedes)
		await ctx.db.query('SELECT delivery.authorize($1,$2,$3)', [r.snapshot, r.consent, receipt]);
	await appendTrace(ctx, {
		about: r.members.map((m) => m.intent),
		kind: 'decided',
		title:
			(r.supersedes ? 'Renewed consent by ' : 'Signed for live by ') +
			ctx.user.name +
			' (' +
			r.name +
			')',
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
