// Explicit delegation and actor state are independent of GitHub deliveries.
import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { readFileSync } from 'node:fs';
import type { Fire } from '../api/cloud-worker';
import type { Forge } from '../api/forge';
import type { User } from '../api/identity';
import type { OpContext } from '../api/ops/registry';

const SECRET = 'test-intent-actor-secret';
const admin: User = { id: 'u-ia', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const read = (f: string) => readFileSync(f, 'utf8');
let run: (name: string, input?: object) => Promise<any>;
let sql: (q: string, p?: unknown[]) => Promise<any[]>;
let ctx: OpContext;
let app: { request: (path: string, init?: RequestInit) => Promise<Response> };
useLocal('gate-intent-actor', { env: { MAIA_GITHUB_WEBHOOK_SECRET: SECRET } });
let actors: typeof import('../api/actors');

const fired: string[] = [];
const github = new Map<number, object>();
const fire: Fire = async (text) => void fired.push(text);
const forge: Forge = {
	check: async () => {},
	pulls: async (ns) =>
		Object.fromEntries(ns.filter((n) => github.has(n)).map((n) => [n, github.get(n)!])) as never
};

let n = 0;
const deliver = async (event: string, payload: object) => {
	const { createHmac } = await import('node:crypto');
	const body = JSON.stringify(payload);
	return app.request('/webhooks/github', {
		method: 'POST',
		headers: {
			'x-github-event': event,
			'x-github-delivery': `ia-${++n}`,
			'x-hub-signature-256': `sha256=${createHmac('sha256', SECRET).update(body).digest('hex')}`
		},
		body
	});
};

beforeAll(async () => {
	const ops = await import('../api/ops');
	run = (name, input = {}) => ops.runOp(name, input, admin);
	ctx = ops.contextFor(admin);
	sql = (q, p = []) => ctx.db.query(q, p);
	app = (await import('../api/index')).app as never;
	actors = await import('../api/actors');
	(await import('../api/forge')).setForge(forge);
	(await import('../api/cloud-worker')).setFire(fire);
});
afterAll(async () => {
	(await import('../api/forge')).setForge(null);
	(await import('../api/cloud-worker')).setFire(null);
});
beforeEach(() => {
	fired.length = 0;
});

async function idea(title: string) {
	const { id } = (await run('intent.create', { title })) as { id: string };
	const { name } = (await run('intent.get', { intent: id })) as { name: string };
	return { id, name };
}
const actor = (id: string) => run('actor.get', { kind: 'intent', key: id });
const titles = async (id: string) =>
	((await run('intent.get', { intent: id })) as { trace: { title: string }[] }).trace.map(
		(t) => t.title
	);

test('the intent actor is declared: states, messages, effects, a lane of the flow view', async () => {
	const decl = actors.declarations().find((d) => d.kind === 'intent');
	expect(decl).toBeDefined();
	expect(decl!.states).toEqual(['idle', 'waiting', 'starting', 'started', 'working', 'done']);
	expect(Object.keys(decl!.messages).sort()).toEqual(
		['delegate', 'freed', 'landed', 'linked', 'started', 'withdraw'].sort()
	);
	expect(decl!.effects).toEqual(['claudeTasks']);
	const { flows } = await run('actor.flows');
	expect(flows.map((f: { kind: string }) => f.kind)).toContain('intent');
});

test('every transition, from the pure handler', () => {
	const a = actors.actorKind('intent')!;
	const at = (state: string, data: object = { name: 'I-9', title: 'T' }) => ({
		kind: 'intent',
		key: '00000000-0000-4000-8000-000000000009',
		state,
		data
	});
	const m = (type: string, payload: object) => ({ type, payload, attempt: 1, seq: 1 });
	const start = { name: 'I-9', title: 'T', waits: '', fire: true };
	const go = (state: string, type: string, payload: object) =>
		actors.decide(a, at(state), m(type, payload));

	const asked = go('idle', 'delegate', start);
	expect(asked.state).toBe('starting');
	expect(asked.effects.map((e) => [e.adapter, e.write.kind, e.reply])).toEqual([
		['claudeTasks', 'fire', 'started']
	]);
	expect(asked.effects[0]!.write).toMatchObject({ intent: at('idle').key });
	// No token: nothing fires, and it says so. Held, or a fire already waiting: nothing at all.
	const none = go('idle', 'delegate', { ...start, fire: false });
	expect([none.effects, none.say]).toEqual([[], 'No cloud worker can start for I-9']);
	expect(go('idle', 'delegate', { ...start, busy: true })).toMatchObject({
		state: 'idle',
		effects: [],
		say: null
	});
	const waits = go('idle', 'delegate', { ...start, waits: 'I-1, I-2' });
	expect([waits.state, waits.effects.length]).toEqual(['waiting', 0]);
	expect(go('waiting', 'freed', start).state).toBe('starting');
	expect(go('waiting', 'withdraw', {}).state).toBe('idle');
	expect(go('starting', 'started', { ok: true, effect: 'fire:x' }).state).toBe('started');
	expect(go('started', 'linked', { pr: 12 })).toMatchObject({ state: 'working' });
	expect((asked.effects[0]!.write as { did: string }).did).toBe(
		'Cloud worker started for I-9: live fired its task'
	);
	expect(go('working', 'landed', {}).state).toBe('done');
	for (const [type, p] of [
		['freed', start],
		['started', { ok: true, effect: 'fire:x' }]
	] as const)
		expect(go('working', type, p)).toMatchObject({ state: 'working', effects: [] });
});

test('a delegation is a message: the actor fires the task and its steps are the trace, in words', async () => {
	const i = await idea('Started by its actor');
	await run('intent.delegate', { intent: i.id, to: 'claude' });
	expect(fired).toHaveLength(1);
	const a = await actor(i.id);
	expect(a.state).toBe('started');
	expect(a.steps.map((s: { type: string }) => s.type)).toEqual(['started', 'delegate']);
	expect(await titles(i.id)).toContain(`Cloud worker started for ${i.name}: live fired its task`);
	await run('intent.delegate', { intent: i.id, to: null });
	expect((await actor(i.id)).state).toBe('idle');
});

test('a signed webhook only updates facts, even for an old conflicting draft named for a delegated intent', async () => {
	const i = await idea('No implicit linkage');
	await run('intent.delegate', { intent: i.id, to: 'claude' });
	expect(fired).toHaveLength(1);
	const facts = {
		conflict: true,
		review: false,
		draft: true,
		queued: false,
		checks: [],
		pushed_at: '2020-01-01T00:00:00Z'
	};
	github.set(951, facts);
	for (const action of ['opened', 'synchronize']) {
		const response = await deliver('pull_request', {
			action,
			pull_request: {
				number: 951,
				title: `Start (${i.name})`,
				draft: true,
				head: { sha: 'd'.repeat(40), ref: `avenMAIA/i-${i.name.slice(2)}` },
				base: { ref: 'main' }
			}
		});
		expect(response.status).toBe(200);
	}
	expect(await sql('SELECT facts FROM pr_facts WHERE pr_number=951')).toEqual([{ facts }]);
	expect((await run('intent.get', { intent: i.id })).pr_number).toBeNull();
	expect((await actor(i.id)).state).toBe('started');
	expect(fired).toHaveLength(1);
});

test('obsolete wake messages cannot launch workers', async () => {
	const i = await idea('No retries');
	for (const type of ['stalled', 'relaunch', 'hand_back']) {
		await expect(
			run('actor.send', {
				kind: 'intent',
				key: i.id,
				type,
				payload: { name: i.name, pr: 12, why: 'conflict', title: 'stale', fire: true }
			})
		).rejects.toThrow('unknown_message');
	}
	expect(fired).toEqual([]);
	expect(await sql('SELECT id FROM actor_message WHERE key=$1', [i.id])).toEqual([]);
});

test('a landing frees a waiting delegation through the actor; a merge ends it', async () => {
	const need = await idea('Needed first');
	const after = await idea('Waits for it');
	await run('intent.needs', { intent: after.id, needs: [{ intent: need.id }] });
	await run('intent.delegate', { intent: after.id, to: 'claude' });
	expect((await actor(after.id)).state).toBe('waiting');
	const { moveIntent } = await import('../api/ops/intents');
	await sql(`UPDATE intent SET state = 'working' WHERE id = $1`, [need.id]);
	await moveIntent(ctx, need.id, 'working', 'merged', 'landed in the test');
	expect((await actor(after.id)).state).toBe('started');
	await sql(`UPDATE intent SET state = 'working' WHERE id = $1`, [after.id]);
	await moveIntent(ctx, after.id, 'working', 'merged', 'landed in the test');
	expect((await actor(after.id)).state).toBe('done');
});

test("the old paths are gone: this flow's fires are the actor's effects only", () => {
	const worker = read('api/ops/worker.ts');
	expect(worker).not.toContain('async function launch(');
	expect(worker).not.toContain('appendTrace');
	for (const f of [
		'api/ops/worker.ts',
		'api/ops/stall-sweep.ts',
		'api/ops/claims.ts',
		'api/ops/snapshot.ts',
		'api/ops/github-events.ts'
	])
		expect(read(f)).not.toMatch(/kind: 'fire'/);
	for (const f of ['api/ops/worker.ts', 'api/ops/stall-sweep.ts'])
		expect(read(f)).not.toContain("from './forge-outbox'");
	expect(read('api/ops/intent-actor.ts')).toMatch(/kind: 'fire'/);
});
