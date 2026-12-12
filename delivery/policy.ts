import { verifySupport } from './support';
// Operator-only policy proposal. Never signs a request or writes the stream.
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { restore, type Plan } from '../api/gates/snapshot';
import type { DbContext } from '../api/ops/registry';
import { register } from '../api/ops/snapshot';
import { checkout } from './checkout';

const sha = z.string().regex(/^[a-f0-9]{40}$/);
const input = z
	.strictObject({
		base: sha,
		runner: sha,
		policy: z.string().regex(/^[a-f0-9]{64}$/),
		intent: z.union([z.uuid(), z.string().regex(/^I-[1-9][0-9]*$/)]).optional(),
		rollback: z.uuid().optional()
	})
	.refine((r) => !!r.intent !== !!r.rollback);
type Request = z.infer<typeof input>;

async function installed(ctx: DbContext, policy: string): Promise<Plan> {
	const [p] = await ctx.db.query<Omit<Parameters<typeof restore>[0], 'extra'>>(
		`SELECT p.digest AS policy,p.required::text[] AS required,
 jsonb_agg(jsonb_build_object('key',o.key,'mount',o.mount,'path',o.location,'check',o.spec)) AS definitions
 FROM delivery.policy p JOIN delivery.obligation o ON o.key=ANY(p.required)
 WHERE p.digest=$1 GROUP BY p.digest,p.required`,
		[policy]
	);
	if (!p) throw Error('Missing policy');
	return restore({ ...p, extra: [] });
}

function transactional(ctx: DbContext, client: PoolClient): DbContext {
	return {
		...ctx,
		db: { ...ctx.db, query: async (sql, params) => (await client.query(sql, params)).rows }
	};
}

export async function stagePolicy(ctx: DbContext, root: string, request: Request) {
	const { intent, rollback, policy, runner, base } = input.parse(request);
	const { policyPlan } = await import('../api/ops/policy-plan');
	const { intentId } = await import('../api/ops/intent-edit');
	const id = intent ? await intentId(ctx, intent) : null;

	const reviewed = id ? await policyPlan(ctx, id) : await installed(ctx, policy);
	if (reviewed.policy !== policy) throw Error('Review does not match Live policy');
	checkout(root, base, undefined, reviewed.protected);
	verifySupport(root, base, reviewed.protected, root, runner);

	// The short write transaction never waits for Git.
	const db = await ctx.db.pool.connect();
	try {
		await db.query('BEGIN');
		const t = transactional(ctx, db);
		if (id) {
			await db.query(
				'LOCK TABLE gate,gate_change,gate_def,baseline,ref,intent IN SHARE MODE NOWAIT'
			);
			const current = await policyPlan(t, id);
			if (current.policy !== policy) throw Error('Policy changed during review');
			await register(db, current);
		} else {
			const { rowCount } = await db.query(
				`SELECT 1 FROM delivery.policy_request r JOIN delivery.stream s ON s.verified=$1
 WHERE r.id=$2 AND r.base=$1 AND r.policy=$3 AND r.runner=$4 AND r.receipt IS NOT NULL AND r.signed_at IS NOT NULL
 AND r.id=(SELECT predecessor FROM delivery.policy_request WHERE signed_at IS NOT NULL ORDER BY signed_at DESC LIMIT 1)`,
				[base, rollback, policy, runner]
			);
			if (rowCount !== 1)
				throw Error('Rollback requires the signed predecessor on the current verified base');
		}
		await installed(t, policy);
		const {
			rows: [row]
		} = await db.query<{ id: string }>('SELECT delivery.request_policy($1,$2,$3,$4,$5) AS id', [
			id,
			base,
			runner,
			policy,
			rollback ?? null
		]);
		if (!row?.id) throw Error('Missing policy request');
		await db.query('COMMIT');
		return { id: row.id, base, runner, policy, required: reviewed.required.length };
	} catch (error) {
		await db.query('ROLLBACK');
		throw error;
	} finally {
		db.release();
	}
}
