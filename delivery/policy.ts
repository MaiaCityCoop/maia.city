import { verifySupport } from './support';
// Operator-only proposal of the delivery tool. Never signs a request or writes the stream.
import { z } from 'zod';
import type { DbContext } from '../api/ops/registry';
import { register } from '../api/ops/snapshot';
import { atomically } from '../api/ops/tx';
import { checkout } from './checkout';

const sha = z.string().regex(/^[a-f0-9]{40}$/);
const input = z.strictObject({
	base: sha,
	runner: sha,
	policy: z.string().regex(/^[a-f0-9]{64}$/),
	intent: z.union([z.uuid(), z.string().regex(/^I-[1-9][0-9]*$/)])
});
type Request = z.infer<typeof input>;

export async function stagePolicy(ctx: DbContext, root: string, request: Request) {
	const { intent, policy, runner, base } = input.parse(request);
	const { pendingPolicy } = await import('../api/ops/policy');
	const { policyPlan } = await import('../api/ops/policy-plan');
	const { intentId } = await import('../api/ops/intent-edit');
	const id = await intentId(ctx, intent);

	const reviewed = await policyPlan(ctx, id);
	if (reviewed.policy !== policy) throw Error('Review does not match Live policy');
	checkout(root, base, undefined, reviewed.protected);
	verifySupport(root, base, reviewed.protected, root, runner, 'base');

	// The short write transaction never waits for Git.
	return atomically(ctx.db.pool, async (t) => {
		await t.db.query(
			'LOCK TABLE gate,gate_change,gate_def,baseline,ref,intent IN SHARE MODE NOWAIT'
		);
		const current = await policyPlan(t, id);
		if (current.policy !== policy) throw Error('Policy changed during review');
		await register({ query: (sql: string, p?: unknown[]) => t.db.query(sql, p) } as never, current);
		const [row] = await t.db.query<{ id: string }>(
			'SELECT delivery.request_policy($1,$2,$3,$4,null) AS id',
			[id, base, runner, policy]
		);
		const summary = await pendingPolicy(t);
		if (
			!summary ||
			summary.id !== row?.id ||
			summary.base !== base ||
			summary.runner !== runner ||
			summary.policy !== policy ||
			summary.intent !== id
		)
			throw Error('Staged policy differs from review');
		return summary;
	});
}
