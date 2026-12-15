// Live only. The trusted reporting job requests a short-lived OIDC token for
// the canonical measurements. The candidate and measurement jobs have no token.
import { jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';
import type { Pool } from 'pg';
import { REVIEW_MEMBERS, assertApproved, type ReviewReader } from './admission';
import { lockIntents } from './intent-edit';
import { OpError } from './registry';
import { ASSIGNED, ASSIGNMENT } from './snapshot-assignment';
import { atomically } from './tx';
import { deliveryWorkflow, snapshotWorkflow } from '../urls';
import { z } from 'zod';
import { CI_AUDIENCE, CI_ISSUER, CI_REPOSITORY, CI_SUBJECT } from '../ci';
import { digest, restore, sourceHash, verdicts, InvalidMeasurements, type Plan } from '../gates';

const hex = z.string().regex(/^[0-9a-f]{64}$/);
export const target = z.strictObject({
	snapshot: z.string().regex(/^[1-9][0-9]{0,18}$/),
	candidate: z.string().regex(/^[0-9a-f]{40}$/),
	manifest: hex
});
/** I-484: quality is the run's browser tests or CI, red; verification is a run that did not finish. */
export const rejection = target.extend({ failure: z.enum(['verification', 'quality']) });
type Rejection = z.infer<typeof rejection>;
export const report = target.extend({
	bundle: hex,
	readings: z
		.array(z.strictObject({ key: hex, value: z.number().nullable() }))
		.min(1)
		.max(10000)
});
export const stageReport = target.extend({
	artifact: hex,
	verifier: z.string().regex(/^[1-9][0-9]{0,18}$/),
	details: z.strictObject({ bundle: hex, site: hex, health: hex })
});
export const observedReport = stageReport.extend({ signature: hex });
export type Observed = z.infer<typeof observedReport>;
export type StageReport = z.infer<typeof stageReport>;
export const stageWorkflow =
	CI_REPOSITORY + '/.github/workflows/stage-snapshot.yml@refs/heads/main';
/** The observer runs by hand, or as the last job of the delivery live started (I-453). */
const driven = CI_REPOSITORY + '/.github/workflows/' + deliveryWorkflow + '@refs/heads/main';
const observer = (c: JWTPayload) =>
	c.workflow_ref === stageWorkflow ||
	(c.workflow_ref === driven && c.job_workflow_ref === stageWorkflow);
export type Report = z.infer<typeof report>;
export type Target = z.infer<typeof target>;
export const audience = (r: Report | StageReport | Observed | Target | Rejection) =>
	CI_AUDIENCE +
	'/delivery/' +
	digest(
		'signature' in r
			? 'observe'
			: 'readings' in r
				? 'report'
				: 'artifact' in r
					? 'stage'
					: 'failure' in r
						? 'reject'
						: 'plan',
		r
	);
export const workflow =
	CI_REPOSITORY + '/.github/workflows/' + snapshotWorkflow + '@refs/heads/main';

// Only Live installs a plan. The runner cannot change a rule, baseline or mount.
export async function register(db: Pick<Pool, 'query'>, p: Plan) {
	const definitions = [...p.protected, ...p.candidate, ...p.old].map((g) => ({
		path: g.path,
		key: g.key,
		mount: g.mount,
		check: g.check
	}));
	restore({
		policy: p.policy,
		required: p.required,
		extra: p.candidate.map((g) => g.key),
		informs: p.old.map((g) => g.key),
		definitions
	});
	await db.query(
		`with installed as (
 insert into delivery.obligation(key,mount,location,spec)
 select (o->>'key')::delivery.digest,(o->>'mount')::delivery.digest,o->>'path',o->'check'
 from jsonb_array_elements($1::jsonb) o on conflict do nothing
)
insert into delivery.policy values($2,$3) on conflict do nothing`,
		[JSON.stringify(definitions), p.policy, p.required]
	);
}

/** The lease a failed job may end: its own, exactly as assigned (I-484). */
const OWN_LEASE = `j.id=$1 and s.active=j.id and j.state='active' and j.base=s.verified
 and j.candidate=$2 and j.manifest=$3 and j.run_id=$4 and j.attempt=$5 and j.attempt='1'
 and j.runner_sha=$6 and s.runner=j.runner_sha and j.requested_at is not null
 and j.deadline>clock_timestamp()`;

export async function snapshotResponse(
	req: Request,
	live: boolean,
	pool: () => Pool,
	keys: JWTVerifyGetKey,
	reviews?: ReviewReader,
	files?: Files
) {
	if (!live) return Response.json({ error: 'not_found' }, { status: 404 });
	const auth = req.headers.get('authorization');
	const denied = () => Response.json({ error: 'untrusted' }, { status: 401 });
	if (!auth?.startsWith('Bearer ')) return denied();
	const path = new URL(req.url).pathname;
	const schema = path.endsWith('/snapshot.observe')
		? observedReport
		: path.endsWith('/snapshot.plan')
			? target
			: path.endsWith('/snapshot.stage')
				? stageReport
				: z.union([report, rejection]);
	// Malformed JSON and schema violations both return invalid_report below.
	const parsed = schema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) return Response.json({ error: 'invalid_report' }, { status: 400 });
	try {
		return Response.json(await receive(pool(), auth.slice(7), parsed.data, keys, reviews, files));
	} catch (e) {
		if (e instanceof OpError) return Response.json({ error: e.code }, { status: e.status });
		if (e instanceof Untrusted) return denied();
		if (e instanceof Stale || (e instanceof Error && 'code' in e && e.code === 'P0002'))
			return Response.json({ error: 'stale_report' }, { status: 409 });
		if (e instanceof InvalidMeasurements)
			return Response.json({ error: 'invalid_measurements' }, { status: 400 });
		throw e;
	}
}

/** Where Live keeps the bytes of every proposed check, by their hash. */
type Files = { get(key: string): Promise<Uint8Array | null | undefined> };

class Untrusted extends Error {}
class Stale extends Error {}
async function receive(
	db: Pool,
	token: string,
	r: Report | StageReport | Observed | Target | Rejection,
	keys: JWTVerifyGetKey,
	reviews?: ReviewReader,
	files?: Files
) {
	const { payload: c } = await jwtVerify(token, keys, {
		algorithms: ['RS256'],
		issuer: CI_ISSUER,
		audience: audience(r),
		maxTokenAge: '5m',
		requiredClaims: ['exp', 'iat', 'jti']
	}).catch(() => {
		throw new Untrusted('Untrusted reporting job');
	});
	if (
		c.aud !== audience(r) ||
		c.repository !== CI_REPOSITORY ||
		c.ref !== 'refs/heads/main' ||
		c.event_name !== 'workflow_dispatch' ||
		!('artifact' in r ? observer(c) : c.workflow_ref === workflow) ||
		typeof c.run_id !== 'string' ||
		typeof c.run_attempt !== 'string' ||
		typeof c.sha !== 'string' ||
		c.workflow_sha !== c.sha
	)
		throw new Untrusted('Untrusted reporting job');
	if ('artifact' in r) {
		const env = 'signature' in r ? 'live' : 'next';
		if (
			c.environment !== env ||
			c.sub !== CI_SUBJECT + ':environment:' + env ||
			c.run_attempt !== '1' ||
			!/^[1-9][0-9]{0,18}$/.test(c.run_id) ||
			c.run_id === r.verifier
		)
			throw new Untrusted('Wrong stage identity');
		return recordObservation(db, r, c.sha, c.run_id, reviews);
	}
	// A failed job can release only its own lease. No fabricated readings or proof.
	if ('failure' in r) {
		// I-484: red browser tests or CI make the snapshot red at once; a lost run only ends its lease.
		const { rowCount } = await db.query(
			r.failure === 'quality'
				? `with current_job as materialized (
select j.id from delivery.snapshot j, delivery.stream s where ${OWN_LEASE} for update of s,j
)
select delivery.quality_red(id) from current_job`
				: `update delivery.snapshot j set deadline=clock_timestamp()
from delivery.stream s
where ${OWN_LEASE}`,
			[r.snapshot, r.candidate, r.manifest, c.run_id, c.run_attempt, c.sha]
		);
		if (rowCount !== 1) throw new Stale('Unassigned or stale failure');
		return { failed: true };
	}
	const {
		rows: [job]
	} = await db.query(
		`select ${ASSIGNMENT} from delivery.snapshot j ${ASSIGNED}
 where j.id=$1 and j.state='active' and j.candidate=$2 and j.manifest=$3 and
 j.run_id=$4 and j.attempt=$5 and j.runner_sha=$6 and j.deadline>clock_timestamp()`,
		[r.snapshot, r.candidate, r.manifest, c.run_id, c.run_attempt, c.sha]
	);
	if (!job) throw new Stale('Unassigned or stale report');
	const plan = restore(job);
	if (!('readings' in r))
		return {
			protectedCount: plan.protected.length,
			checks: [...plan.protected, ...plan.candidate],
			...(plan.old.length ? { old: await withBytes(plan.old, files) } : {})
		};
	return finishReport(db, r, plan);
}

// The runner gets the old bytes with the assignment: it holds no key and no history of its own.
async function withBytes(old: Plan['old'], files?: Files) {
	return Promise.all(
		old.map(async (check) => {
			const bytes = await files?.get('blobs/' + check.check.source);
			if (!bytes || sourceHash(bytes) !== check.check.source)
				throw new OpError(400, 'old_source_missing');
			return { ...check, bytes: Buffer.from(bytes).toString('base64') };
		})
	);
}

async function finishReport(db: Pool, r: Report, plan: Plan) {
	const { proof, results } = verdicts(plan, r.readings, r.snapshot, r.manifest, r.bundle);
	// Lock stream then lease before finish rechecks its deadline against a racing failure.
	const { rowCount } = await db.query(
		`with current_job as materialized (
select j.id from delivery.stream s join delivery.snapshot j on j.id=s.active
where j.id=$1 and j.state='active' and j.deadline>clock_timestamp() for update of s,j
)
select delivery.finish(id,$2,$3,$4,$5,$6,$7) from current_job`,
		[
			r.snapshot,
			r.candidate,
			r.manifest,
			proof,
			r.bundle,
			JSON.stringify(results),
			JSON.stringify(r.readings)
		]
	);
	if (rowCount !== 1) throw new Stale('Expired or superseded report');
	return results;
}

// Claim the send once before network I/O. A lost response leaves the snapshot
// fenced until expiry, so even a retry after the outbox lease cannot start it again.
export async function dispatchSnapshot(
	db: Pool,
	id: string,
	send: (input: Target) => Promise<string>
) {
	const {
		rows: [job]
	} = await db.query<Target>(
		`update delivery.snapshot j set requested_at=clock_timestamp(),runner_sha=s.runner
from delivery.stream s where s.active=j.id and j.id=$1 and j.state='active'
and j.base=s.verified and j.candidate is not null
and j.requested_at is null and j.deadline>clock_timestamp()
returning j.id::text as snapshot,j.candidate,j.manifest`,
		[id]
	);
	if (!job) return false;
	const run = await send(target.parse(job));
	await db.query('select delivery.assign($1,$2)', [id, run]);
	return true;
}

// A duplicate claim is not an acknowledgement. Only a persisted assignment can
// repair a lost local result. Unknown remote acceptance stays visible after expiry.
export async function reconcileDispatch(db: Pool, row: string, id: string, error?: unknown) {
	const {
		rows: [job]
	} = await db.query<{ requested: boolean; assigned: boolean }>(
		`select requested_at is not null as requested,
 run_id is not null and attempt='1' and requested_at is not null and runner_sha is not null as assigned
 from delivery.snapshot where id=$1`,
		[id]
	);
	if (job?.assigned) return true;
	if (error && !job?.requested) throw error;
	const reason = job?.requested ? 'unconfirmed: snapshot dispatch' : 'stale_before_send';
	await db.query(
		`update forge_outbox set error=$2, parked_at=clock_timestamp()
 where id=$1 and sent_at is null and key='snapshot:'||$3::text and kind='dispatch'
 and body=jsonb_build_object('kind','dispatch','snapshot',$3::text)`,
		[row, reason, id]
	);
	throw Error(reason, { cause: error });
}

// The deployment is confirmed and its signed set of checks comes into force, or neither happens.
async function observeRelease(db: Pool, r: Observed, runner: string, run: string, receipt: string) {
	const {
		snapshot,
		candidate,
		artifact,
		details: { bundle, site }
	} = r;
	// Loaded here: only Live observes, and the jobs that import this file have no configuration.
	const { activateChecks, signedChecks } = await import('./policy-activation');
	return atomically(db, async (t) => {
		const checks = await signedChecks(t, snapshot);
		const rows = await t.db.query(
			`select delivery.observe(j.id,j.candidate,j.artifact,$7)
from delivery.snapshot j join delivery.release r on j.id=r.snapshot
join delivery.stage_evidence e using(snapshot) cross join delivery.stream s
where j.id=$1 and j.candidate=$2 and j.manifest=$3 and j.artifact=$4 and j.run_id=$5 and s.runner=$6
and r.receipt=$8 and r.effects is distinct from 'unused' and r.signed_at is not null and r.observed is null and r.staged=e.evidence
and e.details->>'bundle'=$9 and e.details->>'site'=$10 and e.run_id<>$11
and e.artifact=j.artifact and e.policy=j.policy and e.runner_sha=s.runner`,
			[
				snapshot,
				candidate,
				r.manifest,
				artifact,
				r.verifier,
				runner,
				receipt,
				r.signature,
				bundle,
				site,
				run
			]
		);
		if (rows.length !== 1) throw new Stale('Not signed or already observed');
		await activateChecks(t, snapshot, checks);
		return { receipt };
	});
}

async function recordObservation(
	db: Pool,
	r: StageReport | Observed,
	runner: string,
	run: string,
	reviews?: ReviewReader
) {
	const {
		snapshot,
		candidate,
		artifact,
		details: { bundle, site, health }
	} = r;
	const live = 'signature' in r;
	if (
		health !==
		digest('deployment', [snapshot, candidate, artifact, live ? 'live' : 'next', bundle, site])
	)
		throw new Untrusted('Mismatched health evidence');
	const receipt = digest(live ? 'observe' : 'stage', [r, runner, run, '1']);
	if ('signature' in r) return observeRelease(db, r, runner, run, receipt);

	const {
		rows: [current]
	} = await db.query(
		`select ${REVIEW_MEMBERS} as members
 from delivery.stageable j cross join delivery.stream s
 where j.id=$1 and j.candidate=$2 and j.manifest=$3 and j.artifact=$4 and j.run_id=$5 and s.runner=$6
 and not exists(select from delivery.stage_evidence where snapshot=j.id or run_id=$7)`,
		[snapshot, candidate, r.manifest, artifact, r.verifier, runner, run]
	);
	if (!current) throw new Stale('Stage no longer current');
	await assertApproved(reviews ?? null, current.members);
	const intents = (current.members as { intent: string }[]).map((m) => m.intent);
	const { releaseChecks } = await import('./policy-plan');
	const staged = await atomically(db, async (t) => {
		await lockIntents(t, intents);
		// What the signer will read must already hold here: the set, its names and every old result.
		await releaseChecks(t, snapshot);
		return t.db.query(
			`with staged as materialized (
select j.id,j.candidate,j.manifest,j.artifact,j.policy,s.runner,delivery.stage(j.id,j.artifact,$7) as consent
from delivery.stageable j cross join delivery.stream s
where j.id=$1 and j.candidate=$2 and j.manifest=$3 and j.artifact=$4 and j.run_id=$5 and s.runner=$6
and ${REVIEW_MEMBERS}=$10::jsonb and not exists(select from delivery.stage_evidence where snapshot=j.id or run_id=$8)
)
insert into delivery.stage_evidence(snapshot,candidate,manifest,artifact,policy,runner_sha,evidence,run_id,attempt,details)
select id,candidate,manifest,artifact,policy,runner,$7,$8,'1',$9::jsonb from staged where consent is not null returning snapshot`,
			[
				r.snapshot,
				r.candidate,
				r.manifest,
				r.artifact,
				r.verifier,
				runner,
				receipt,
				run,
				JSON.stringify(r.details),
				JSON.stringify(current.members)
			]
		);
	});
	if (staged.length !== 1) throw new Stale('Stage no longer current');
	return { receipt };
}
