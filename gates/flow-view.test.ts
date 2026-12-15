// G (I-263) One flow view draws every actor flow. Slice 3 of I-258: the view is drawn from what runs,
// the actor declarations and the one trace (I-275), never by hand:
//   - actor.flows answers one lane per declared actor kind: its states, transitions, the messages it
//     accepts and the adapters its effects go through, with numbers from the recorded steps per
//     state (instances, handled, failed, waiting, last) and per transition (taken), and its newest
//     subjects to pick from;
//   - actor.route { subject } answers one subject's route: its steps and every step its round trips
//     caused in other actors (followed by correlation, oldest first), and the messages that still
//     wait, each with why (a timer, a retry after an error, or due for the next pass);
//   - only admins read either;
//   - the Flows view replaces Automations: an admins' app, its own chunk, read-only, reading only
//     actor.flows, actor.route and mail.flows; since I-317 mail is drawn like every actor, on the
//     flow canvas (src/lib/flow), and mail.flows only shows a mail actor's mail.
import { beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import * as z from 'zod';
import type { User } from '../api/identity';
import type { OpContext } from '../api/ops/registry';

const admin: User = { id: 'u-flows', name: 'Ada', role: 'admin', liveRole: 'admin', agent: true };
const tom: User = { ...admin, id: 'u-tom', role: 'traveler', liveRole: 'traveler' };
const root = new URL('../', import.meta.url).pathname;
const read = (path: string) => readFileSync(root + path, 'utf8');

let ctx: OpContext;
let run: (name: string, input?: object, user?: User) => Promise<any>;
const { sql } = useLocal('gate-flows');
let engine: typeof import('../api/ops/actors');
let declarations: typeof import('../api/actors').declarations;

const K = 'flow-relay';

beforeAll(async () => {
	const ops = await import('../api/ops');
	ctx = ops.contextFor(admin);
	run = (name, input = {}, user = admin) => ops.runOp(name, input, user);
	engine = await import('../api/ops/actors');
	const actors = await import('../api/actors');
	declarations = actors.declarations;
	// A relay: "start" moves to busy and asks another instance to "pass"; "pass" fails until its
	// payload says ok; "finish" ends it; "later" is only ever sent as a timer.
	actors.registerActor(
		actors.defineActor({
			kind: K,
			description: 'A test actor of the flow view gate',
			initial: 'idle',
			data: {},
			states: ['idle', 'busy', 'done'],
			transitions: [
				['idle', 'busy'],
				['busy', 'done']
			],
			messages: {
				start: z.object({ next: z.string() }),
				pass: z.object({ ok: z.boolean() }),
				finish: z.object({}),
				later: z.object({})
			},
			effects: ['zernio'],
			handle(_s, m) {
				switch (m.type) {
					case 'start':
						return {
							state: 'busy',
							send: [{ key: m.payload.next, type: 'pass', payload: { ok: true } }]
						};
					case 'pass':
						if (!m.payload.ok) throw new Error('not ok');
						return { state: 'busy', send: [{ type: 'finish' }] };
					case 'finish':
						return { state: 'done' };
					case 'later':
						return {};
				}
			}
		})
	);
});

test('actor.flows draws one lane per declared actor kind, with numbers from the recorded steps', async () => {
	await engine.send(ctx, { kind: K, key: 'a', type: 'start', payload: { next: 'b' } });
	await engine.send(ctx, { kind: K, key: 'c', type: 'pass', payload: { ok: false } });
	await engine.send(ctx, { kind: K, key: 'a', type: 'later', delay_s: 3600 });
	await engine.run(ctx, { budgetMs: 10_000 });

	const { flows } = await run('actor.flows');
	// Every declared kind, and nothing else: drawn from the declarations the engine runs.
	expect(flows.map((f: any) => f.kind).sort()).toEqual(
		declarations()
			.map((d) => d.kind)
			.sort()
	);
	const lane = flows.find((f: any) => f.kind === K);
	expect(lane).toMatchObject({
		description: 'A test actor of the flow view gate',
		initial: 'idle',
		states: ['idle', 'busy', 'done'],
		transitions: [
			['idle', 'busy'],
			['busy', 'done']
		],
		messages: ['start', 'pass', 'finish', 'later'],
		effects: ['zernio']
	});

	const node = (s: string) => lane.numbers.states.find((n: any) => n.state === s);
	// a: start (idle -> busy); b: pass (idle -> busy), finish (busy -> done); c: pass failed in idle.
	expect(node('idle')).toMatchObject({ handled: 2, failed: 1, instances: 1, waiting: 1 });
	expect(node('busy')).toMatchObject({ handled: 1, failed: 0, instances: 1, waiting: 1 });
	expect(node('done')).toMatchObject({ handled: 0, failed: 0, instances: 1, waiting: 0 });
	expect(typeof node('idle').last).toBe('string');
	expect(node('done').last).toBeString();
	expect(lane.numbers.edges).toEqual(
		expect.arrayContaining([
			{ from: 'idle', to: 'busy', taken: 2 },
			{ from: 'busy', to: 'done', taken: 1 }
		])
	);
	expect(lane.numbers.edges).toHaveLength(2);
	// Its newest subjects, to pick one and see its route.
	expect(lane.subjects.map((s: any) => s.key).sort()).toEqual(['a', 'b', 'c']);
	expect(lane.subjects.find((s: any) => s.key === 'b')).toMatchObject({
		subject: `${K}:b`,
		state: 'done'
	});

	await expect(run('actor.flows', {}, tom)).rejects.toMatchObject({ status: 403 });
});

test("actor.route follows one subject's round trips across actors and says where it waits and why", async () => {
	const route = await run('actor.route', { subject: `${K}:a` });
	expect(route.subject).toBe(`${K}:a`);
	expect(route.state).toBe('busy');
	// a's start caused b's pass, which caused b's finish: one trip, oldest first.
	expect(route.steps.map((s: any) => [s.subject, s.type, s.from, s.to, s.outcome])).toEqual([
		[`${K}:a`, 'start', 'idle', 'busy', 'ok'],
		[`${K}:b`, 'pass', 'idle', 'busy', 'ok'],
		[`${K}:b`, 'finish', 'busy', 'done', 'ok']
	]);
	const [first] = await sql(
		`SELECT correlation::text FROM trace WHERE kind = 'step' AND subject = $1 ORDER BY seq LIMIT 1`,
		[`${K}:a`]
	);
	expect(route.steps[0].correlation).toBe(first.correlation);
	expect(route.steps[1].caused_by).toBe(route.steps[0].message);
	// The timer waits in a's inbox.
	expect(route.waiting).toEqual([
		expect.objectContaining({ subject: `${K}:a`, type: 'later', why: 'timer' })
	]);

	// A failed message waits out its retry, with its error.
	const failed = await run('actor.route', { subject: `${K}:c` });
	expect(failed.steps.map((s: any) => [s.type, s.outcome])).toEqual([['pass', 'failed']]);
	expect(failed.waiting).toEqual([
		expect.objectContaining({ type: 'pass', why: 'retry', error: 'not ok', attempts: 1 })
	]);

	// A subject with nothing recorded answers its initial state and an empty route.
	expect(await run('actor.route', { subject: `${K}:nobody` })).toMatchObject({
		state: 'idle',
		steps: [],
		waiting: []
	});
	await expect(run('actor.route', { subject: 'no-such-kind:x' })).rejects.toMatchObject({
		status: 404
	});
	await expect(run('actor.route', { subject: `${K}:a` }, tom)).rejects.toMatchObject({
		status: 403
	});
});

test('the Flows view replaces Automations: an admins’ app, its own chunk, read-only', async () => {
	const { appsFor } = await import('../src/lib/apps');
	expect(appsFor('admin').find((a) => a.view === 'flows')?.title).toBe('Flows');
	expect(appsFor('admin').map((a) => a.view as string)).not.toContain('automations');
	expect(appsFor('traveler').map((a) => a.view as string)).not.toContain('flows');
	// An old link to Automations lands on Flows.
	const { canonicalView } = await import('../src/lib/views');
	expect(canonicalView('automations')).toBe('flows');

	expect(existsSync(root + 'src/lib/Automations.svelte')).toBe(false);
	const page = read('src/routes/+page.svelte');
	expect(page).toMatch(/import\('#lib\/Flows\.svelte'\)/);
	expect(page).not.toMatch(/import \w+ from '#lib\/Flows\.svelte'/);
	expect(page).not.toMatch(/Automations/);

	// The view and its parts read only the flows, the routes and the mail flows, and take no input.
	// I-317: the lanes became one node canvas under src/lib/flow (gates/flow-canvas.test.ts).
	const parts = [
		'src/lib/Flows.svelte',
		...readdirSync(root + 'src/lib/flow').map((f) => `src/lib/flow/${f}`)
	];
	const ops = new Set<string>();
	for (const p of parts) {
		const src = read(p);
		for (const m of src.matchAll(/op<[^>]*>\(\s*'([a-z_.]+)'/g)) ops.add(m[1]!);
		expect(src).not.toMatch(/<(input|textarea|select|form)\b|contenteditable|\{@html/);
	}
	expect([...ops].sort()).toEqual(['actor.flows', 'actor.route', 'mail.flows']);
});
