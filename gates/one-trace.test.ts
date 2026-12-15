// G (I-275) One trace for every flow. The actor engine's steps are records of the one trace table,
// never a second history beside it:
//   - an actor step is a trace record (kind step) about its subject, with its structured fields
//     (actor kind and key, message, from and to state, effects, sent, outcome, error, ms, attempt);
//     the actor_step table is gone;
//   - every record names the message that caused it and the round trip's correlation id: a message a
//     handler sends, and the answer an effect's adapter sends back through the outbox, carry the
//     correlation of the message that started it, so one correlation follows the whole trip.
import { beforeAll, expect, test } from 'bun:test';
import * as z from 'zod';
import type { User } from '../api/identity';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-trace', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
let engine: typeof import('../api/ops/actors');

const published: string[] = [];
const publisher = {
	publish: async (input: { content: string }) => {
		published.push(input.content);
		return { id: 'z-1' };
	},
	read: async () => ({}),
	reschedule: async () => ({}),
	cancel: async () => ({})
};
const { run, sql, ctx, provide } = useLocal('gate-trace', { as: admin });
const K = 'trace-relay';
const steps = (where: string, params: unknown[]) =>
	sql(
		`SELECT kind, subject, outcome, cause::text, correlation::text, data FROM trace
		 WHERE kind = 'step' AND ${where} ORDER BY seq`,
		params
	);

beforeAll(async () => {
	provide('publisher', publisher as never);
	engine = await import('../api/ops/actors');
	const { defineActor, registerActor } = await import('../api/actors');
	// A relay: "start" moves to busy and asks the next instance to "pass" it on; "pass" publishes a
	// post whose answer comes back as "answered".
	registerActor(
		defineActor({
			kind: K,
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
				pass: z.object({ title: z.string() }),
				answered: z.object({ ok: z.boolean(), effect: z.string() })
			},
			effects: ['zernio'],
			handle(_s, m) {
				switch (m.type) {
					case 'start':
						return {
							state: 'busy',
							send: [{ key: m.payload.next, type: 'pass', payload: { title: 'trace relay' } }]
						};
					case 'pass':
						return {
							state: 'busy',
							effects: [
								{
									adapter: 'zernio',
									write: {
										kind: 'publish',
										post: `relay-${crypto.randomUUID()}`,
										input: { content: m.payload.title }
									} as never,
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

test('an actor step is a trace record about its subject; actor_step is gone', async () => {
	await engine.send(ctx, { kind: K, key: 's1', type: 'start', payload: { next: 'other' } });
	await engine.run(ctx, { budgetMs: 10_000 });

	expect(
		await sql(`SELECT 1 FROM information_schema.tables WHERE table_name = 'actor_step'`)
	).toEqual([]);

	const [step] = await steps('subject = $1', [`${K}:s1`]);
	expect(step).toMatchObject({
		kind: 'step',
		subject: `${K}:s1`,
		outcome: 'ok',
		data: { kind: K, key: 's1', type: 'start', from: 'idle', to: 'busy', attempt: 1 }
	});
	expect(typeof step.data.ms).toBe('number');
	expect(step.data.sent).toEqual([
		expect.objectContaining({ kind: K, key: 'other', type: 'pass' })
	]);
	expect(step.cause).toBeString();
	expect(step.correlation).toBeString();

	// actor.get reads its steps from the one trace.
	const a = await run('actor.get', { kind: K, key: 's1' });
	expect(a.steps.map((s: any) => [s.from, s.to, s.type, s.outcome])).toEqual([
		['idle', 'busy', 'start', 'ok']
	]);
});

test('a round trip is followed by its correlation id, each record naming its cause', async () => {
	published.length = 0;
	await engine.send(ctx, { kind: K, key: 'r1', type: 'start', payload: { next: 'r2' } });
	await engine.run(ctx, { budgetMs: 10_000 });
	// The outbox sent the post; its answer comes back to r2 as a message, handled next pass.
	await engine.run(ctx, { budgetMs: 10_000 });
	expect(published).toEqual(['trace relay']);

	const [first] = await steps('subject = $1', [`${K}:r1`]);
	const trip = await steps('correlation = $1::uuid', [first.correlation]);
	expect(trip.map((r: any) => [r.subject, r.data.type])).toEqual([
		[`${K}:r1`, 'start'],
		[`${K}:r2`, 'pass'],
		[`${K}:r2`, 'answered']
	]);
	// Each step's message was caused by the message of the step before it.
	const [start, pass, answered] = trip;
	expect(pass.data.caused_by).toBe(start.cause);
	expect(answered.data.caused_by).toBe(pass.cause);
	expect(start.data.caused_by).toBeNull();
	// The root message is the correlation.
	expect(start.cause).toBe(start.correlation);
	// actor.route follows the same trip.
	const route = await run('actor.route', { subject: `${K}:r1` });
	expect(JSON.stringify(route)).toContain(`${K}:r2`);
});
