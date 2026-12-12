// G (I-275) One trace for every flow. The actor engine's steps, people's and agents' checkpoints and
// the judge's verdicts are records of the one trace table, never a second history beside it:
//   - an actor step is a trace record (kind step) about its subject, with its structured fields
//     (actor kind and key, message, from and to state, effects, sent, outcome, error, ms, attempt);
//     the actor_step table is gone;
//   - every record names the message that caused it and the round trip's correlation id: a message a
//     handler sends, and the answer an effect's adapter sends back through the outbox, carry the
//     correlation of the message that started it, so trace.of { correlation } follows the whole trip;
//   - trace.of { subject } answers one subject's timeline, steps and checkpoints together, filterable
//     by kind;
//   - a gate run is one record with its counts on the intent; only a failing verdict is a record of
//     its own, so intent.get stays small with a 270-gate run.
import { beforeAll, expect, test } from 'bun:test';
import * as z from 'zod';
import type { User } from '../api/identity';
import { gateDef, recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-trace', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
let engine: typeof import('../api/ops/actors');

const { forge, posted } = recordingForge();
const { run, sql, ctx } = useLocal('gate-trace', { as: admin, forge });

beforeAll(async () => {
	engine = await import('../api/ops/actors');
	const { defineActor, registerActor } = await import('../api/actors');
	// A relay: "start" moves to busy and asks the next instance to "pass" it on; "pass" posts a
	// check whose answer comes back as "answered".
	registerActor(
		defineActor({
			kind: 'trace-relay',
			description: 'A test actor of the one-trace gate',
			initial: 'idle',
			data: {},
			states: ['idle', 'busy', 'done'],
			transitions: [
				['idle', 'busy'],
				['busy', 'done']
			],
			messages: {
				start: z.object({ next: z.string() }),
				pass: z.object({ sha: z.string() }),
				answered: z.object({ ok: z.boolean(), effect: z.string() })
			},
			effects: ['github'],
			handle(s, m) {
				switch (m.type) {
					case 'start':
						return {
							state: 'busy',
							send: [{ key: m.payload.next, type: 'pass', payload: { sha: 'f'.repeat(40) } }]
						};
					case 'pass':
						return {
							state: 'busy',
							effects: [
								{
									adapter: 'github',
									write: {
										kind: 'check',
										check: {
											sha: m.payload.sha,
											name: 'trace relay',
											conclusion: 'success',
											title: 'ok',
											summary: ''
										}
									},
									reply: 'answered'
								}
							]
						};
					case 'answered':
						return { state: 'done' };
				}
			}
		})
	);
});

const K = 'trace-relay';

test('an actor step is a trace record about its subject; actor_step is gone', async () => {
	const intent = await run('intent.create', { title: 'A subject of steps' });
	await engine.send(ctx, { kind: K, key: intent.id, type: 'start', payload: { next: 'other' } });
	await engine.run(ctx, { budgetMs: 10_000 });

	expect(
		await sql(`SELECT 1 FROM information_schema.tables WHERE table_name = 'actor_step'`)
	).toEqual([]);

	const timeline = await run('trace.of', { subject: `${K}:${intent.id}` });
	const step = timeline.records.find((r: any) => r.kind === 'step');
	expect(step).toMatchObject({
		kind: 'step',
		subject: `${K}:${intent.id}`,
		outcome: 'ok',
		data: { kind: K, key: intent.id, type: 'start', from: 'idle', to: 'busy', attempt: 1 }
	});
	expect(typeof step.data.ms).toBe('number');
	expect(step.data.sent).toEqual([
		expect.objectContaining({ kind: K, key: 'other', type: 'pass' })
	]);
	expect(step.cause).toBeString();
	expect(step.correlation).toBeString();

	// Its subject is an intent: the step is in the intent's own trace, beside the checkpoints.
	await run('trace.append', { intent: intent.id, kind: 'note', title: 'A checkpoint' });
	const got = await run('intent.get', { intent: intent.id });
	expect(got.trace.map((t: any) => t.kind)).toEqual(expect.arrayContaining(['step', 'note']));
	const both = await run('trace.of', { subject: `intent:${intent.id}` });
	expect(both.records.map((r: any) => r.kind)).toEqual(expect.arrayContaining(['step', 'note']));
	const only = await run('trace.of', { subject: `intent:${intent.id}`, kinds: ['step'] });
	expect(only.records.every((r: any) => r.kind === 'step')).toBe(true);

	// actor.get reads its steps from the one trace.
	const a = await run('actor.get', { kind: K, key: intent.id });
	expect(a.steps.map((s: any) => [s.from, s.to, s.type, s.outcome])).toEqual([
		['idle', 'busy', 'start', 'ok']
	]);
});

test('a round trip is followed by its correlation id, each record naming its cause', async () => {
	posted.length = 0;
	await engine.send(ctx, { kind: K, key: 'r1', type: 'start', payload: { next: 'r2' } });
	await engine.run(ctx, { budgetMs: 10_000 });
	// The outbox sent the check; its answer comes back to r2 as a message, handled next pass.
	await engine.run(ctx, { budgetMs: 10_000 });
	expect(posted.map((c) => c.name)).toEqual(['trace relay']);

	const first = (await run('trace.of', { subject: `${K}:r1` })).records[0];
	const trip = await run('trace.of', { correlation: first.correlation });
	expect(trip.records.map((r: any) => [r.subject, r.data.type])).toEqual([
		[`${K}:r1`, 'start'],
		[`${K}:r2`, 'pass'],
		[`${K}:r2`, 'answered']
	]);
	// Each step's message was caused by the message of the step before it.
	const [start, pass, answered] = trip.records;
	expect(pass.data.caused_by).toBe(start.cause);
	expect(answered.data.caused_by).toBe(pass.cause);
	expect(start.data.caused_by).toBeNull();
	// The root message is the correlation.
	expect(start.cause).toBe(start.correlation);
});

test('historical gate traces show the run and its individual failures together', async () => {
	const { activeGate } = await import('../test/helpers/active-gate');
	const intent = await run('intent.create', { title: 'Judged by many gates' });
	await run('intent.update', { intent: intent.id, pr_number: 7275 });
	const gates = [];
	for (let n = 0; n < 30; n++)
		gates.push(
			await activeGate(
				admin,
				gateDef(`gates/holds-${n}.test.ts`, { title: `Holds ${n}`, scope: 'global' })
			)
		);
	const sha = 'a'.repeat(40);
	const { appendTrace } = await import('../api/ops/intents');
	const before = (await run('intent.get', { intent: intent.id })).trace.length;
	const failed = gates.slice(0, 2).map((g) => g.id);
	for (const gate of failed)
		await appendTrace(ctx, {
			about: [intent.id],
			kind: 'measured',
			title: 'Historical failure',
			outcome: 'fail',
			data: { gate, sha }
		});
	await appendTrace(ctx, {
		about: [intent.id],
		kind: 'measured',
		title: 'Historical run',
		outcome: 'fail',
		data: {
			run: 'trace-run',
			sha,
			planned: gates.length,
			failed,
			passed: gates.length - failed.length
		}
	});
	const trace = (await run('intent.get', { intent: intent.id })).trace;
	const added = trace.slice(0, trace.length - before);
	const measured = added.filter((t: any) => t.kind === 'measured');
	// Two failing verdicts and one run record, not 30 records.
	expect(measured).toHaveLength(3);
	const runRecord = measured.find((t: any) => t.data?.planned !== undefined);
	expect(runRecord).toMatchObject({ outcome: 'fail', data: { run: 'trace-run', sha } });
	expect(runRecord.data.failed).toHaveLength(2);
	expect(runRecord.data.passed).toBeGreaterThanOrEqual(28);
	const failing = measured.filter((t: any) => t.data?.gate);
	expect(failing.map((t: any) => t.outcome)).toEqual(['fail', 'fail']);
	expect(failing.map((t: any) => t.data.gate).sort()).toEqual([...runRecord.data.failed].sort());
});
