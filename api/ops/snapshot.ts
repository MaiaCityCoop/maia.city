// Live only. The trusted reporting job requests a short-lived OIDC token for
// the canonical measurements. The candidate and measurement jobs have no token.
import { jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Pool } from 'pg';
import { snapshotWorkflow } from '../urls';
import { z } from 'zod';
import { CI_AUDIENCE, CI_ISSUER, CI_REPOSITORY } from '../ci';
import { sourceHash, digest, restore, verdicts, InvalidMeasurements, type Plan } from '../gates';

const hex = z.string().regex(/^[0-9a-f]{64}$/);
export const target = z.strictObject({
	snapshot: z.string().regex(/^[1-9][0-9]{0,18}$/),
	candidate: z.string().regex(/^[0-9a-f]{40}$/),
	manifest: hex
});
export const report = target.extend({
	bundle: hex,
	readings: z
		.array(z.strictObject({ key: hex, value: z.number() }))
		.min(1)
		.max(10000)
});
export type Report = z.infer<typeof report>;
export type Target = z.infer<typeof target>;
export const audience = (r: Report | Target) =>
	CI_AUDIENCE + '/delivery/' + digest('readings' in r ? 'report' : 'plan', r);
export const workflow =
	CI_REPOSITORY + '/.github/workflows/' + snapshotWorkflow + '@refs/heads/main';

// Only Live installs a plan. The runner cannot change a rule, baseline or mount.
export async function register(db: Pool, p: Plan) {
	const definitions = [...p.protected, ...p.candidate].map((g) => ({
		path: g.path,
		key: g.key,
		mount: g.mount,
		check: g.check
	}));
	restore({
		policy: p.policy,
		required: p.required,
		extra: p.candidate.map((g) => g.key),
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

export async function snapshotResponse(
	req: Request,
	live: boolean,
	pool: () => Pool,
	keys: JWTVerifyGetKey,
	blob: (hash: string) => Promise<Uint8Array | null>
) {
	if (!live) return Response.json({ error: 'not_found' }, { status: 404 });
	const auth = req.headers.get('authorization');
	const denied = () => Response.json({ error: 'untrusted' }, { status: 401 });
	if (!auth?.startsWith('Bearer ')) return denied();
	const schema = new URL(req.url).pathname.endsWith('/snapshot.plan') ? target : report;
	// Malformed JSON and schema violations both return invalid_report below.
	const parsed = schema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) return Response.json({ error: 'invalid_report' }, { status: 400 });
	try {
		return Response.json(await receive(pool(), auth.slice(7), parsed.data, keys, blob));
	} catch (e) {
		if (e instanceof Untrusted) return denied();
		if (e instanceof Stale || (e instanceof Error && 'code' in e && e.code === 'P0002'))
			return Response.json({ error: 'stale_report' }, { status: 409 });
		if (e instanceof InvalidMeasurements)
			return Response.json({ error: 'invalid_measurements' }, { status: 400 });
		throw e;
	}
}

class Untrusted extends Error {}
class Stale extends Error {}
async function receive(
	db: Pool,
	token: string,
	r: Report | Target,
	keys: JWTVerifyGetKey,
	blob: (hash: string) => Promise<Uint8Array | null>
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
		c.workflow_ref !== workflow ||
		typeof c.run_id !== 'string' ||
		typeof c.run_attempt !== 'string' ||
		typeof c.sha !== 'string' ||
		c.workflow_sha !== c.sha
	)
		throw new Untrusted('Untrusted reporting job');
	const {
		rows: [job]
	} = await db.query(
		`select s.policy,p.required::text[] as required,s.extra::text[] as extra,
 (select jsonb_agg(jsonb_build_object('key',o.key,'mount',o.mount,'path',o.location,'check',o.spec))
 from delivery.obligation o where o.key=any(p.required || s.extra)) as definitions
 from delivery.snapshot s join delivery.policy p on p.digest=s.policy
 where s.id=$1 and s.state='active' and s.candidate=$2 and s.manifest=$3 and
 s.run_id=$4 and s.attempt=$5 and s.runner_sha=$6 and s.deadline>clock_timestamp()`,
		[r.snapshot, r.candidate, r.manifest, c.run_id, c.run_attempt, c.sha]
	);
	if (!job) throw new Stale('Unassigned or stale report');
	const plan = restore(job);
	if (!('readings' in r)) return assignment(plan, blob);
	const { proof, results } = verdicts(plan, r.readings, r.snapshot, r.manifest, r.bundle);
	await db.query('select delivery.finish($1,$2,$3,$4,$5,$6,$7)', [
		r.snapshot,
		r.candidate,
		r.manifest,
		proof,
		r.bundle,
		JSON.stringify(results),
		JSON.stringify(r.readings)
	]);
	return results;
}

async function assignment(plan: Plan, blob: (hash: string) => Promise<Uint8Array | null>) {
	const sources: Record<string, string> = {};
	const hashes = [...new Set(plan.protected.map((g) => g.check.source))];
	for (let i = 0; i < hashes.length; i += 12) {
		const chunk = hashes.slice(i, i + 12);
		const bytes = await Promise.all(chunk.map((h) => blob(h)));
		for (const [index, content] of bytes.entries()) {
			const hash = chunk[index];
			if (!content || sourceHash(content) !== hash) throw Error('Damaged gate source ' + hash);
			sources[hash] = Buffer.from(content).toString('base64');
		}
	}
	return { checks: [...plan.protected, ...plan.candidate], sources };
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
and j.policy=s.policy and j.base=s.verified and j.candidate is not null
and j.requested_at is null and j.deadline>clock_timestamp()
returning j.id::text as snapshot,j.candidate,j.manifest`,
		[id]
	);
	if (!job) return false;
	const run = await send(target.parse(job));
	await db.query('select delivery.assign($1,$2)', [id, run]);
	return true;
}
