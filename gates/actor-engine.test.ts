// G (I-261) The actor engine: durable inboxes, pure handlers, one scheduler, effects through adapters.
// Slice 1 of I-258. Every flow will run on one primitive, so its promises are pinned here on a test
// actor, on a local database with a recording publisher:
//   - one instance handles its messages one at a time, in the order they were sent, each exactly once,
//     however many scheduler passes run at once;
//   - a handler is pure: the engine commits its state, effects and sent messages in one transaction
//     and records the step (from, to, message, effects, outcome, ms);
//   - a delay is a message with deliver_at: it waits, and blocks nothing sent after it;
//   - a failed handler is recorded, retried with backoff and blocks the instance's later messages
//     until it passes or gives up (dead), so order is never broken;
//   - an undeclared transition, message or adapter is refused and commits nothing;
//   - an effect names its adapter and goes through the one outbox: duplicates merge by key, a refused
//     send waits, and the adapter's answer comes back to the actor as a message;
//   - declarations are plain data (the view of I-258 draws them);
//   - one Neon schedule, /jobs/actors every minute, delivers due messages and drains the outbox.
import { afterEach, beforeAll, expect, test } from 'bun:test';
import * as z from 'zod';
import { useLocal } from '../test/helpers/local';

const { provide, run, sql, ctx } = useLocal('gate-actors');

let engine: typeof import('../api/ops/actors');

/** A Zernio that records what it publishes, or refuses with an error. */
const posted: { title: string }[] = [];
let refusal: string | null = null;
const refuse = (e: string | null) => {
	refusal = e;
};
const publisher = {
	publish: async (input: { content: string }) => {
		if (refusal) throw new Error(refusal);
		posted.push({ title: input.content });
		return { id: 'z-1' };
	},
	read: async () => ({}),
	reschedule: async () => ({}),
	cancel: async () => ({})
};

type Data = { seen: number[]; replies: number };

beforeAll(async () => {
	provide('publisher', publisher as never);
	engine = await import('../api/ops/actors');
	const { defineActor, registerActor } = await import('../api/actors');
	registerActor(
		defineActor({
			kind: 'gate-counter',
			description: 'A test actor of the engine gate',
			initial: 'idle',
			data: { seen: [], replies: 0 } as Data,
			states: ['idle', 'counting', 'done'],
			transitions: [
				['idle', 'counting'],
				['counting', 'counting'],
				['counting', 'done']
			],
			messages: {
				add: z.object({ n: z.number() }),
				later: z.object({ n: z.number(), delay_s: z.number() }),
				flaky: z.object({ passOn: z.number() }),
				explode: z.object({}),
				jump: z.object({}),
				propose: z.object({ title: z.string() }),
				opened: z.object({ ok: z.boolean() })
			},
			effects: ['zernio'],
			handle(s, m) {
				const data = s.data as Data;
				switch (m.type) {
					case 'add':
						return { state: 'counting', data: { ...data, seen: [...data.seen, m.payload.n] } };
					case 'later':
						return {
							send: [{ type: 'add', payload: { n: m.payload.n }, delay_s: m.payload.delay_s }]
						};
					case 'flaky':
						if (m.attempt < m.payload.passOn) throw new Error(`flaky attempt ${m.attempt}`);
						return { state: 'counting', data: { ...data, seen: [...data.seen, -m.attempt] } };
					case 'explode':
						throw new Error('always');
					case 'jump':
						return { state: s.state === 'idle' ? 'done' : 'idle' };
					case 'propose':
						return {
							effects: [
								{
									adapter: 'zernio',
									write: {
										kind: 'publish',
										post: 'proposal',
										input: { content: m.payload.title }
									} as never,
									reply: 'opened'
								}
							]
						};
					case 'opened':
						return { data: { ...data, replies: data.replies + 1 } };
				}
			}
		})
	);
});
afterEach(async () => {
	posted.length = 0;
	refuse(null);
	await sql("DELETE FROM trace WHERE kind = 'step'");
	await sql('DELETE FROM actor_message');
	await sql('DELETE FROM actor');
	await sql('DELETE FROM forge_outbox');
});

const K = 'gate-counter';
const to = (key: string, type: string, payload: unknown = {}) =>
	engine.send(ctx, { kind: K, key, type, payload });
const view = (key: string) => engine.read(ctx, K, key);
const dueNow = () =>
	sql(`UPDATE actor_message SET deliver_at = now(), retry_at = NULL WHERE handled_at IS NULL`);

test('one instance handles its messages in order, one step each, recorded', async () => {
	for (const n of [1, 2, 3]) await to('a', 'add', { n });
	await to('b', 'add', { n: 9 });
	const ran = await engine.run(ctx, { budgetMs: 10_000 });
	expect(ran.handled).toBe(4);
	const a = await view('a');
	expect(a.state).toBe('counting');
	expect((a.data as Data).seen).toEqual([1, 2, 3]);
	expect(a.version).toBe(3);
	expect(a.steps.map((s) => [s.from, s.to, s.type, s.outcome])).toEqual([
		['counting', 'counting', 'add', 'ok'],
		['counting', 'counting', 'add', 'ok'],
		['idle', 'counting', 'add', 'ok']
	]);
	expect(a.steps.every((s) => typeof s.ms === 'number')).toBe(true);
	expect((await view('b')).data).toEqual({ seen: [9], replies: 0 });
});

test('passes running at once never handle a message twice or out of order', async () => {
	for (let n = 1; n <= 12; n++) await to('c', 'add', { n });
	await Promise.all([
		engine.run(ctx, { budgetMs: 10_000 }),
		engine.run(ctx, { budgetMs: 10_000 }),
		engine.run(ctx, { budgetMs: 10_000 })
	]);
	const c = await view('c');
	expect((c.data as Data).seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
	expect(c.steps).toHaveLength(12);
	expect(await sql('SELECT 1 FROM actor_message WHERE handled_at IS NULL')).toHaveLength(0);
});

test('a delay is a message with deliver_at: it waits and blocks nothing sent after it', async () => {
	await to('d', 'later', { n: 100, delay_s: 60 });
	await to('d', 'add', { n: 1 });
	await engine.run(ctx, { budgetMs: 10_000 });
	expect((await view('d')).data).toEqual({ seen: [1], replies: 0 });
	const [waiting] = await sql(
		`SELECT type, deliver_at > now() + interval '50 seconds' AS later FROM actor_message
		 WHERE handled_at IS NULL`
	);
	expect(waiting).toEqual({ type: 'add', later: true });
	await dueNow();
	await engine.run(ctx, { budgetMs: 10_000 });
	expect((await view('d')).data).toEqual({ seen: [1, 100], replies: 0 });
});

test('a failed handler is recorded, retried with backoff, and holds the later messages back', async () => {
	await to('f', 'flaky', { passOn: 2 });
	await to('f', 'add', { n: 5 });
	await engine.run(ctx, { budgetMs: 10_000 });
	let f = await view('f');
	expect(f.state).toBe('idle');
	expect(f.steps.map((s) => [s.type, s.outcome, s.error])).toEqual([
		['flaky', 'failed', 'flaky attempt 1']
	]);
	const [held] = await sql(
		`SELECT attempts, retry_at > now() AS waits FROM actor_message WHERE type = 'flaky'`
	);
	expect(held).toEqual({ attempts: 1, waits: true });
	await dueNow();
	await engine.run(ctx, { budgetMs: 10_000 });
	f = await view('f');
	expect((f.data as Data).seen).toEqual([-2, 5]);
});

test('a handler that keeps failing gives up (dead) and the instance moves on', async () => {
	await to('g', 'explode');
	await to('g', 'add', { n: 7 });
	for (let i = 0; i < engine.MAX_ATTEMPTS; i++) {
		await engine.run(ctx, { budgetMs: 10_000 });
		await dueNow();
	}
	await engine.run(ctx, { budgetMs: 10_000 });
	const g = await view('g');
	expect(g.steps.filter((s) => s.type === 'explode').map((s) => s.outcome)).toEqual([
		'dead',
		...Array(engine.MAX_ATTEMPTS - 1).fill('failed')
	]);
	expect((g.data as Data).seen).toEqual([7]);
});

test('an undeclared transition, message or adapter is refused and commits nothing', async () => {
	await to('h', 'jump');
	await engine.run(ctx, { budgetMs: 10_000 });
	const h = await view('h');
	expect(h.state).toBe('idle');
	expect(h.steps.map((s) => [s.type, s.outcome])).toEqual([['jump', 'rejected']]);
	expect(h.steps[0]!.error).toContain('idle -> done');
	await expect(to('h', 'nope')).rejects.toThrow('unknown_message');
	await expect(to('h', 'add', { n: 'x' })).rejects.toThrow('bad_payload');
	await expect(
		engine.send(ctx, { kind: 'no-such', key: 'x', type: 'add', payload: {} })
	).rejects.toThrow('unknown_actor');
});

test('an effect names its adapter, goes through the one outbox, and its answer comes back', async () => {
	refuse('zernio /posts: 429');
	await to('j', 'propose', { title: 's1' });
	await to('j', 'propose', { title: 's1' });
	await engine.run(ctx, { budgetMs: 10_000 });
	// Refused: one row (the same key merges), naming its adapter and the actor to answer.
	const rows = await sql('SELECT adapter, reply FROM forge_outbox WHERE sent_at IS NULL');
	expect(rows).toEqual([
		{ adapter: 'zernio', reply: expect.objectContaining({ kind: K, key: 'j', type: 'opened' }) }
	]);
	const steps = (await view('j')).steps;
	expect(steps[0]!.effects).toEqual([
		expect.objectContaining({ adapter: 'zernio', key: 'publish:proposal' })
	]);
	refuse(null);
	await sql('UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL');
	posted.length = 0;
	await engine.run(ctx, { budgetMs: 10_000 });
	expect(posted.map((c) => c.title)).toEqual(['s1']);
	await engine.run(ctx, { budgetMs: 10_000 });
	expect(((await view('j')).data as Data).replies).toBe(1);
});

test('declarations are plain data, and the ops read an actor and send it a message', async () => {
	const kinds = (await run('actor.kinds', {})) as any[];
	const decl = kinds.find((k) => k.kind === K);
	expect(JSON.parse(JSON.stringify(decl))).toEqual(decl);
	expect(decl.states).toEqual(['idle', 'counting', 'done']);
	expect(decl.transitions).toContainEqual(['idle', 'counting']);
	expect(decl.effects).toEqual(['zernio']);
	expect(decl.messages.add.properties.n.type).toBe('number');
	await run('actor.send', { kind: K, key: 'k', type: 'add', payload: { n: 4 } });
	const got = (await run('actor.get', { kind: K, key: 'k' })) as any;
	expect(got.data.seen).toEqual([4]);
	expect(got.steps[0].outcome).toBe('ok');
});

test('one Neon schedule runs the engine every minute and drains the outbox', async () => {
	// I-335: neon.ts schedules the JOBS table (api/jobs.ts).
	const { JOBS } = await import('../api/jobs');
	expect(JOBS['/jobs/actors']?.cron).toBe('* * * * *');
	expect((await import('../neon')).default.triggers?.actors?.functionPath).toBe('/jobs/actors');
	// The outbox has one drain: the engine's pass, not a schedule of its own.
	expect(Object.keys(JOBS)).not.toContain('/jobs/forge-outbox');
	const { jobs } = await import('../api/routes/jobs');
	await to('s', 'add', { n: 1 });
	const r = await (await jobs.request('/actors', { method: 'POST' })).json();
	expect(r).toMatchObject({ handled: 1 });
});
