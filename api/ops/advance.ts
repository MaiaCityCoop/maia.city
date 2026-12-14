// I-453: live drives the delivery. Each pass reads what the delivery schema already says and starts
// the one step that follows from it: verify what waits, put a verified snapshot on next, put a
// signed release on live. It decides nothing new: the job asks live for authorization again, and
// only a person's passkey signs. A step is started a bounded number of times, live only once.
import type { DeliveryStep } from '../forge';
import type { DeliveryWrite } from '../outbox/delivery';
import { config, isPglite } from '../config';
import { enqueue } from './forge-outbox';
import { z } from 'zod';
import { requireLiveDelivery } from './delivery';
import { intentId, intentKey } from './intent-edit';
import { policyPlan } from './policy-plan';
import { defineOp, OpError, type OpContext } from './registry';
import { transaction } from './tx';

type Wanted = { base: string; inputs: DeliveryStep; tries: number; wait: number };

const TARGET = `'runner',s.runner,'snapshot',j.id::text,'candidate',j.candidate,'manifest',j.manifest,
 'artifact',j.artifact,'verifier',j.run_id`;
const ON_RUNNER = 'j.policy=s.policy AND j.runner_sha=s.runner';

/** Every step the state asks for now. wait: the minutes after which an unanswered start is over. */
const WANTED = `WITH s AS (SELECT * FROM delivery.stream)
SELECT 'live:'||j.id AS base, jsonb_build_object('operation','live','signature',r.receipt,${TARGET}) AS inputs,
 1 AS tries, 0 AS wait
 FROM s CROSS JOIN delivery.release r JOIN delivery.snapshot j ON j.id=r.snapshot
 WHERE ${ON_RUNNER} AND r.receipt IS NOT NULL AND r.signed_at IS NOT NULL AND r.observed IS NULL AND r.effects='unused'
UNION ALL
SELECT 'next:'||j.id, jsonb_build_object('operation','next',${TARGET}), 2, 35
 FROM s CROSS JOIN delivery.stageable j
 WHERE ${ON_RUNNER} AND NOT EXISTS (SELECT FROM delivery.release r WHERE r.snapshot=j.id)
UNION ALL
SELECT 'publish:'||coalesce((SELECT max(id) FROM delivery.snapshot),0)||':'||coalesce(max(c.turn),0),
 jsonb_build_object('operation','publish','runner',s.runner), 3, 12
 FROM s LEFT JOIN delivery.change c ON c.state='ready' AND NOT EXISTS (
   SELECT FROM unnest(c.needs) n WHERE NOT EXISTS (
     SELECT FROM delivery.change p WHERE p.id=n AND p.state='verified'))
 GROUP BY s.active, s.runner
 HAVING CASE WHEN s.active IS NULL THEN count(c.id)>0
   ELSE EXISTS (SELECT FROM delivery.snapshot a WHERE a.id=s.active AND a.deadline<=clock_timestamp()) END`;

const wanted = (ctx: OpContext) => ctx.db.query<Wanted>(WANTED);
const baseOf = (step: string) => step.slice(0, step.lastIndexOf('#'));

/** How often a step was started, and whether its last start may still be running. */
async function startsOf(ctx: OpContext, base: string, wait: number) {
	const [past] = await ctx.db.query<{ n: number; open: boolean; last: string | null }>(
		`SELECT count(*)::int AS n, max(coalesce(sent_at,parked_at)) AS last,
 coalesce(bool_or(coalesce(sent_at,parked_at,now()) > now()-make_interval(mins=>$2)),false) AS open
 FROM forge_outbox WHERE kind='advance' AND starts_with(key,$1||'#')`,
		[base, wait]
	);
	return past!;
}

/** Queues the steps that are due. The stream row serializes two passes. */
export async function advance(ctx: OpContext) {
	if (!config.github.acceptSnapshots && !isPglite()) return [];
	return transaction(ctx, async (t) => {
		const [stream] = await t.db.query(
			'SELECT singleton FROM delivery.stream FOR UPDATE SKIP LOCKED'
		);
		if (!stream) return [];
		const due: { write: DeliveryWrite }[] = [];
		for (const { base, inputs, tries, wait } of await wanted(t)) {
			const past = await startsOf(t, base, wait);
			if (past.n < tries && !past.open)
				due.push({ write: { kind: 'advance', step: `${base}#${past.n + 1}`, inputs } });
		}
		const kept = await enqueue(t, (sql, p) => t.db.query<{ key: string }>(sql, p), due);
		return kept.map(({ write }) => (write as DeliveryWrite).step);
	});
}

/**
 * Starts one step. The reservation commits before GitHub is asked, so a lost answer is never sent
 * again: the row stays unconfirmed, and only a later try with its own number may follow.
 */
export async function startStep(ctx: OpContext, w: DeliveryWrite, id: string) {
	const [reserved] = await ctx.db.query(
		`UPDATE forge_outbox SET error='unconfirmed', parked_at=clock_timestamp()
 WHERE id=$1 AND sent_at IS NULL AND error IS DISTINCT FROM 'unconfirmed' RETURNING id`,
		[id]
	);
	if (!reserved) throw Error('Step already started');
	const asked = w.inputs.operation === 'policy';
	if (!asked && !(await wanted(ctx)).some((s) => s.base === baseOf(w.step)))
		return { started: false };
	try {
		return { run: await ctx.ports.forge!.start(w.inputs) };
	} catch (e) {
		// GitHub said no: nothing runs, so the ordinary backoff may ask again.
		if (e instanceof Error && /^github \S+: (401|403|404|410|422|429)\b/.test(e.message))
			await ctx.db.query(
				"UPDATE forge_outbox SET error=NULL, parked_at=NULL WHERE id=$1 AND error='unconfirmed'",
				[id]
			);
		throw e;
	}
}

/** A policy job is over after this many minutes, whatever it answered. */
const POLICY_WAIT = 12;

export const advanceOps = [
	defineOp({
		name: 'pipeline.steps',
		kind: 'query',
		description:
			'What the delivery waits for now: each step Live wants, how often it was started, and stuck: no start is left, so someone has to look at its run.',
		input: z.strictObject({}),
		run: async (ctx) => {
			const steps = [];
			for (const { base, tries, wait } of await wanted(ctx)) {
				const { n, open, last } = await startsOf(ctx, base, wait);
				steps.push({ step: base, started: n, of: tries, last, stuck: n >= tries && !open });
			}
			return steps;
		}
	}),
	defineOp({
		name: 'policy.request',
		kind: 'mutation',
		description:
			"Have the trusted job stage this intent's gate changes, with main as the delivery tool, as the policy the owner signs. It signs and changes nothing itself.",
		input: z.strictObject({ intent: intentKey }),
		run: async (ctx, i) => {
			requireLiveDelivery();
			const id = await intentId(ctx, i.intent);
			const [at] = await ctx.db.query<{ name: string; verified: string | null }>(
				"SELECT 'I-'||i.seq AS name, (SELECT verified FROM delivery.stream) AS verified FROM intent i WHERE i.id=$1",
				[id]
			);
			const runner = (await ctx.ports.forge?.history('main', 1))?.[0];
			if (!at?.verified || !runner) throw new OpError(400, 'not_ready');
			const { policy } = await policyPlan(ctx, id);
			const base = `policy:${policy}:${runner}`;
			return transaction(ctx, async (t) => {
				await t.db.query('SELECT singleton FROM delivery.stream FOR UPDATE');
				const { n, open } = await startsOf(t, base, POLICY_WAIT);
				if (open) return { step: `${base}#${n}`, queued: false };
				const step = `${base}#${n + 1}`;
				const inputs: DeliveryStep = {
					operation: 'policy',
					runner,
					base: at.verified!,
					review: at.name,
					policy
				};
				const kept = await enqueue(t, (sql, p) => t.db.query<{ key: string }>(sql, p), [
					{ write: { kind: 'advance', step, inputs } as DeliveryWrite }
				]);
				return { step, queued: kept.length === 1 };
			});
		}
	})
];
