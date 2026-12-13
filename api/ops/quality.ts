import { deliveryRates } from './delivery-rates';
import { currentResult, GATE_OBLIGATION, CURRENT_GATE, type GateResult } from './gate-library';
import { UNMET } from './needs';
import type { OpContext } from './registry';
import { change } from '../watch';

/**
 * I-351: a lost claim, over claim c and its intent i, for the window $1..$2: the lease ran out while
 * still held, on an intent its worker left nothing pending on. A worker stops on purpose after its PR
 * opens (the PR signals watch it), after intent.ask (a person decides) and when its needs have not
 * landed; those lapses are planned, as the intent stands now. What is left is a worker that died.
 */
export const LOST = `c.holder IS NOT NULL AND c.expires_at >= $1 AND c.expires_at < least($2::timestamptz, now())
	AND i.pr_number IS NULL AND i.needs_decision IS NULL
	AND NOT EXISTS (SELECT 1 FROM intent_need n JOIN intent x ON x.id = n.need_id
	                WHERE n.intent_id = i.id AND ${UNMET})`;

/** The intents of the lost claims in a window, newest lapse first (I-351). */
export const lostClaims = (ctx: OpContext, window: string[]) =>
	ctx.db.query<{ intent: string; name: string }>(
		`SELECT i.id AS intent, 'I-' || i.seq AS name FROM claim c JOIN intent i ON i.id = c.intent_id
		 WHERE ${LOST} ORDER BY c.expires_at DESC`,
		window
	);

// Only the signed obligations on the Live verified tip count. No completed proof means unknown.
async function coverage(ctx: OpContext) {
	const rows = await ctx.db.query<GateResult & { name: string }>(`
 SELECT coalesce('G-'||g.seq,k.key) AS name,${CURRENT_GATE}
 FROM delivery.stream stream JOIN delivery.policy policy ON policy.digest=stream.policy
 CROSS JOIN unnest(policy.required) k(key)
 LEFT JOIN (SELECT active.id,active.seq,active.def_hash,active.state,o.key ${GATE_OBLIGATION}
 JOIN gate active ON active.id=gd.gate_id AND active.def_hash=gd.def_hash AND active.state='active') g ON g.key=k.key
 WHERE EXISTS (SELECT 1 FROM delivery.snapshot j WHERE j.policy=stream.policy AND j.runner_sha=stream.runner
 AND j.candidate=stream.verified AND j.state='green' AND j.finished_at IS NOT NULL) ORDER BY k.key`);
	return rows.length ? rows.filter((r) => !currentResult(r).latest).map((r) => r.name) : null;
}

type Rates = Awaited<ReturnType<typeof deliveryRates>>;
async function counts(ctx: OpContext, window: string[], delivery?: Rates) {
	const [lost, r] = await Promise.all([
		lostClaims(ctx, window),
		delivery === undefined ? deliveryRates(ctx, window) : delivery
	]);
	return {
		expired_claims: lost.length,
		failed: r?.failed ?? null,
		conflicts: r?.conflicts ?? null,
		expired: r?.expired ?? null
	};
}

export async function qualityOf(
	ctx: OpContext,
	window: string[],
	prior: string[],
	delivery?: Rates
) {
	const [now, before, missing] = await Promise.all([
		counts(ctx, window, delivery),
		counts(ctx, prior),
		coverage(ctx)
	]);
	const rising: string[] = (Object.keys(now) as (keyof typeof now)[]).filter(
		(k) => (change(now[k], before[k]) ?? 0) > 0
	);
	if (missing?.length) rising.push('missing');
	return {
		...now,
		before,
		missing,
		rising,
		source: 'Live delivery snapshots, verified policy readings and lost claims'
	};
}
