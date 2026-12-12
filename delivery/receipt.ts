// Live only. The trusted reporting job requests a short-lived OIDC token for
// the canonical measurements. The candidate and measurement jobs have no token.
import { jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Pool } from 'pg';
import { z } from 'zod';
import { CI_AUDIENCE, CI_ISSUER, CI_REPOSITORY, githubCiKeys } from '../api/ci';
import { digest, restore, verdicts, type Plan } from './verify';

const hex = z.string().regex(/^[0-9a-f]{64}$/);
const report = z.strictObject({
	snapshot: z.string().regex(/^[1-9][0-9]{0,18}$/),
	candidate: z.string().regex(/^[0-9a-f]{40}$/),
	manifest: hex,
	bundle: hex,
	readings: z
		.array(z.strictObject({ key: hex, value: z.number().finite() }))
		.min(1)
		.max(10000)
});
export type Report = z.infer<typeof report>;
export const audience = (r: Report) => CI_AUDIENCE + '/delivery/' + digest('report', r);
export const workflow = CI_REPOSITORY + '/.github/workflows/verify-snapshot.yml@refs/heads/main';

// Only Live installs a plan. The runner cannot change a rule, baseline or mount.
export async function register(db: Pool, p: Plan) {
	const definitions = [...p.protected, ...p.candidate].map((g) => ({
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
 insert into delivery.obligation(key,mount,spec)
 select (o->>'key')::delivery.digest,(o->>'mount')::delivery.digest,o->'check'
 from jsonb_array_elements($1::jsonb) o on conflict do nothing
)
insert into delivery.policy values($2,$3) on conflict do nothing`,
		[JSON.stringify(definitions), p.policy, p.required]
	);
}

export async function receive(
	db: Pool,
	token: string,
	body: unknown,
	keys: JWTVerifyGetKey = githubCiKeys
) {
	const r = report.parse(body);
	const { payload: c } = await jwtVerify(token, keys, {
		algorithms: ['RS256'],
		issuer: CI_ISSUER,
		audience: audience(r),
		maxTokenAge: '5m',
		requiredClaims: ['exp', 'iat', 'jti']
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
		throw Error('Untrusted reporting job');
	const {
		rows: [job]
	} = await db.query(
		`select s.policy,p.required::text[] as required,s.extra::text[] as extra,
 (select jsonb_agg(jsonb_build_object('key',o.key,'mount',o.mount,'check',o.spec))
 from delivery.obligation o where o.key=any(p.required || s.extra)) as definitions
 from delivery.snapshot s join delivery.policy p on p.digest=s.policy
 where s.id=$1 and s.state='active' and s.candidate=$2 and s.manifest=$3 and
 s.run_id=$4 and s.attempt=$5 and s.runner_sha=$6 and s.deadline>clock_timestamp()`,
		[r.snapshot, r.candidate, r.manifest, c.run_id, c.run_attempt, c.sha]
	);
	if (!job) throw Error('Unassigned or stale report');
	const plan = restore(job);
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
