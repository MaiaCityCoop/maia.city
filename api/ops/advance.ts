// I-453: live drives the delivery. Each pass reads what the delivery schema already says and starts
// the one step that follows from it: verify what waits, put a verified snapshot on next, put a
// signed release on live. It decides nothing new: the job asks live for authorization again, and
// only a person's passkey signs. A step is started a bounded number of times, live only once.
import type { DeliveryStep } from '../forge';
import type { DeliveryWrite } from '../outbox';
import { config, isPglite } from '../config';
import { drain, enqueue } from './forge-outbox';
import { log } from '../log';
import { z } from 'zod';
import { requireLiveDelivery } from './delivery';
import { intentId, intentKey } from './intent-edit';
import { changesOf } from './gate-changes';
import { defineOp, OpError, type OpContext } from './registry';
import { transaction } from './tx';

/** A step with its history: n starts so far, open while the last one may still be running. */
type Step = {
	base: string;
	inputs: DeliveryStep;
	tries: number;
	n: number;
	open: boolean;
	last: string | null;
};

const TARGET = `'runner',s.runner,'snapshot',j.id::text,'candidate',j.candidate,'manifest',j.manifest,
 'artifact',j.artifact,'verifier',j.run_id`;
const ON_RUNNER = 'j.runner_sha=s.runner';

/** Every step the state asks for now. wait: the minutes after which an unanswered start is over. */
const WANTED = `WITH s AS (SELECT policy,runner,active FROM delivery.stream)
SELECT 'live:'||j.id||':'||left(r.receipt,12) AS base, jsonb_build_object('operation','live','signature',r.receipt,${TARGET}) AS inputs,
 1 AS tries, 35 AS wait
 FROM s CROSS JOIN delivery.release r JOIN delivery.snapshot j ON j.id=r.snapshot
 WHERE ${ON_RUNNER} AND r.receipt IS NOT NULL AND r.signed_at IS NOT NULL AND r.observed IS NULL AND r.effects='unused'
UNION ALL
-- A release observed meanwhile moved this one's members: its staging starts afresh, at once.
SELECT 'next:'||j.id||':'||coalesce((SELECT max(snapshot) FROM delivery.release WHERE observed IS NOT NULL),0), jsonb_build_object('operation','next',${TARGET}), 2, 35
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

// Deploying began and nobody confirmed it. It is never started again by itself.
const BEGUN = `SELECT 'live:'||snapshot||':'||left(receipt,12) AS base, NULL::jsonb AS inputs, 1 AS tries, 35 AS wait
 FROM delivery.release WHERE receipt IS NOT NULL AND observed IS NULL AND effects='started'`;

// A start that GitHub refused still waits for its own retry, however long that takes.
const WITH_STARTS = (
	SET: string
) => `SELECT w.base, w.inputs, w.tries, p.n, p.open, p.last FROM (${SET}) w
 CROSS JOIN LATERAL (SELECT count(*)::int AS n, max(coalesce(sent_at,parked_at)) AS last,
   coalesce(bool_or((sent_at IS NULL AND error IS DISTINCT FROM 'unconfirmed')
     OR coalesce(sent_at,parked_at)>now()-make_interval(mins=>w.wait)),false) AS open
  FROM forge_outbox WHERE kind='advance' AND starts_with(key,w.base||'#')) p`;
const WANTED_STEPS = WITH_STARTS(WANTED);
const BEGUN_STEPS = WITH_STARTS(BEGUN);
const POLICY_STEP = WITH_STARTS(
	'SELECT $1::text AS base, NULL::jsonb AS inputs, 3 AS tries, 12 AS wait'
);

const wanted = (ctx: OpContext) => ctx.db.query<Step>(WANTED_STEPS);
const baseOf = (step: string) => step.slice(0, step.lastIndexOf('#'));

/** The wanted steps with their history. Nothing new is verified while a verified one goes to next:
 * a newer result would take its place half-way. One that used up its starts holds nothing back. */
async function steps(ctx: OpContext) {
	const all = await wanted(ctx);
	const staging = all.some((s) => s.inputs.operation === 'next' && (s.open || s.n < s.tries));
	return all.filter((s) => !(staging && s.inputs.operation === 'publish'));
}

/** Queues the steps that are due. The stream row serializes two passes. */
export async function advance(ctx: OpContext) {
	if (!config.github.acceptSnapshots && !isPglite()) return [];
	return transaction(ctx, async (t) => {
		const [stream] = await t.db.query(
			'SELECT singleton FROM delivery.stream FOR UPDATE SKIP LOCKED'
		);
		if (!stream) return [];
		const due = (await steps(t)).filter((s) => s.n < s.tries && !s.open);
		const kept = await enqueue(
			t,
			(sql, p) => t.db.query<{ key: string }>(sql, p),
			due.map(({ base, n, inputs }) => ({
				write: { kind: 'advance', step: `${base}#${n + 1}`, inputs } as DeliveryWrite
			}))
		);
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
	const forge = ctx.ports.forge!;
	let asking = false;
	try {
		// The job refuses any other tool than the signed one. Do not spend a start on that.
		if ((await forge.history('main', 1))[0] !== w.inputs.runner)
			throw Error('waits: main is not the signed delivery tool');
		asking = true;
		return { run: await forge.start(w.inputs) };
	} catch (e) {
		// Not asked, or GitHub said no: nothing runs, so the ordinary backoff may ask again.
		const refused =
			e instanceof Error && /^github \S+: (401|403|404|410|422|429)\b/.test(e.message);
		if (!asking || refused)
			await ctx.db.query(
				"UPDATE forge_outbox SET error=NULL, parked_at=NULL WHERE id=$1 AND error='unconfirmed'",
				[id]
			);
		throw e;
	}
}

/**
 * The next step, now. Whatever goes wrong here changes nothing for the caller: the step stays
 * wanted, its starts stay bounded, and the clock's pass comes within a minute.
 */
export async function wake(ctx: OpContext) {
	try {
		const steps = await advance(ctx);
		const { sent } = await drain(ctx);
		return { steps: steps.length, sent };
	} catch (error) {
		log('warn', 'delivery.wake_failed', { error });
		return { steps: 0, sent: 0 };
	}
}

export const advanceOps = [
	defineOp({
		name: 'pipeline.steps',
		kind: 'query',
		description:
			'What the delivery waits for now: each step Live wants, how often it was started, and stuck: no start is left, so someone has to look at its run.',
		input: z.strictObject({}),
		run: async (ctx) => {
			const rows = [...(await steps(ctx)), ...(await ctx.db.query<Step>(BEGUN_STEPS))];
			return rows.map(({ base, n, tries, last, open }) => ({
				step: base,
				started: n,
				of: tries,
				last,
				stuck: n >= tries && !open
			}));
		}
	}),
	defineOp({
		name: 'policy.request',
		kind: 'mutation',
		description:
			"Have the trusted job stage main as the delivery tool the owner signs. The tool is signed alone: an intent's check changes travel with its release. It signs and changes nothing itself.",
		input: z.strictObject({ intent: intentKey }),
		run: async (ctx, i) => {
			requireLiveDelivery();
			const id = await intentId(ctx, i.intent);
			const [at] = await ctx.db.query<{ name: string; verified: string | null; policy: string }>(
				"SELECT 'I-'||i.seq AS name, (SELECT verified FROM delivery.stream) AS verified,(SELECT policy FROM delivery.stream) AS policy FROM intent i WHERE i.id=$1",
				[id]
			);
			const runner = (await ctx.ports.forge?.history('main', 1))?.[0];
			if (!at?.verified || !runner) throw new OpError(400, 'not_ready');
			if ((await changesOf(ctx, id)).length) throw new OpError(400, 'tool_alone');
			const { policy } = at;
			const base = `policy:${policy}:${runner}`;
			return transaction(ctx, async (t) => {
				await t.db.query('SELECT singleton FROM delivery.stream FOR UPDATE');
				const [{ n, open }] = await t.db.query<Step>(POLICY_STEP, [base]);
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
