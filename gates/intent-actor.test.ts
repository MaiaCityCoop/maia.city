// G (I-265) An intent's way from delegation to merged runs on one actor: the intent actor.
// 2026-12-10: starting a worker, waiting for needs, firing it again, linking its PR, waking a stalled
// PR and handing an intent back were five code paths (startWorker, startFreed, relaunchPending,
// linkPrByTitle's callers, the stall sweep), each writing its own trace note and outbox row, so where
// an intent stood and why was nowhere in one place. Now:
//   - an `intent` actor (api/ops/intent-actor.ts) is declared: its states, its messages, its effect
//     (the task's fire, for a start and a wake alike, I-285) and every transition, a lane of the flow
//     view;
//   - every trigger is a message to it: a delegation, a withdrawal, a landing that frees it, the
//     schedule's relaunch, a hand-back, the PR link, a stalled PR, the merge;
//   - every fire of this flow is its effect through the outbox, and nowhere else;
//   - its steps are the intent's trace, in words (a step may say what happened);
//   - today's two stalls: an idea's draft PR links at once and the actor says working; a quiet draft
//     is woken by the actor's fire.
import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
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
let stop = async () => {};
let actors: typeof import('../api/actors');

const fired: string[] = [];
const github = new Map<number, object>();
const fire: Fire = async (text) => void fired.push(text);
/** Every open PR as GitHub holds it, read just now (so the pass plans nothing for it). */
const openPrs = () =>
	[...github].map(([number, facts]) => ({
		number,
		sha: 'f'.repeat(40),
		at: Date.now(),
		facts: facts as never
	}));
const forge: Forge = {
	check: async () => {},
	pulls: async (ns) =>
		Object.fromEntries(ns.filter((n) => github.has(n)).map((n) => [n, github.get(n)!])) as never,
	// I-319: the pass reads every open PR with its snapshot and stores them in pr_facts.
	pipelineFacts: async () => ({ branches: [], prs: openPrs(), runs: [] }),
	heal: async () => {},
	dispatch: async () => {}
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
	process.env.MAIA_GITHUB_WEBHOOK_SECRET = SECRET;
	const { startLocal } = await import('../api/local');
	const local = await startLocal({
		dataDir: 'memory://',
		apiUrl: 'http://localhost:0',
		filesDir: `/tmp/maia-gate-intent-actor-${process.pid}`
	});
	stop = local.stop;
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
	await stop();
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
		[
			'delegate',
			'freed',
			'hand_back',
			'landed',
			'linked',
			'relaunch',
			'stalled',
			'started',
			'withdraw'
		].sort()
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
	expect(go('started', 'relaunch', start).effects[0]!.write.kind).toBe('fire');
	expect(go('started', 'linked', { pr: 12 })).toMatchObject({ state: 'working' });
	const wake = { name: 'I-9', pr: 12, why: 'it conflicts with main', fire: true };
	const woken = go('working', 'stalled', wake);
	expect([woken.state, woken.effects[0]!.adapter, woken.effects[0]!.reply]).toEqual([
		'working',
		'claudeTasks',
		'started'
	]);
	expect((woken.effects[0]!.write as { text: string }).text).toContain(
		'PR #12 needs its worker: it conflicts with main.'
	);
	expect(go('working', 'stalled', { ...wake, busy: true }).effects).toEqual([]);
	// The outbox traces a sent fire by its did (I-287): the start's and the wake's words.
	expect((asked.effects[0]!.write as { did: string }).did).toBe(
		'Cloud worker started for I-9: live fired its task'
	);
	expect((woken.effects[0]!.write as { did: string }).did).toBe(
		'Cloud worker woken for I-9: PR #12, it conflicts with main'
	);
	expect(go('working', 'landed', {}).state).toBe('done');
	expect(go('done', 'hand_back', start).state).toBe('starting');
	expect(go('done', 'hand_back', { ...start, waits: 'I-1' }).state).toBe('waiting');
	// A relaunch, a freeing or a start's answer that comes late changes nothing once it is linked.
	for (const [type, p] of [
		['relaunch', start],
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

test("today's first stall: an idea's draft PR links at once, and the actor says working", async () => {
	const i = await idea('Its draft links at once');
	await run('intent.delegate', { intent: i.id, to: 'claude' });
	await deliver('pull_request', {
		action: 'opened',
		pull_request: {
			number: 951,
			title: `Start (${i.name})`,
			draft: true,
			head: { sha: 'd951', ref: `avenMAIA/i-${i.name.slice(2)}` },
			base: { ref: 'main' }
		}
	});
	const got = await run('intent.get', { intent: i.id });
	expect(got.pr_number).toBe(951);
	const a = await actor(i.id);
	expect(a).toMatchObject({ state: 'working' });
});

test("today's second stall: a quiet draft is woken by the actor's fire", async () => {
	const i = await idea('A quiet draft');
	await run('intent.update', { intent: i.id, pr_number: 961 });
	github.set(961, {
		conflict: false,
		review: false,
		queued: false,
		checks: [],
		draft: true,
		labels: [],
		pushed_at: new Date(Date.now() - 2 * 3600_000).toISOString(),
		changes_requested: false
	});
	await (await import('../api/ops/pipeline-survey')).survey(ctx);
	expect(fired.filter((t) => t.startsWith(`Wake intent ${i.name} `))).toHaveLength(1);
	const a = await actor(i.id);
	const step = a.steps.find((s: { type: string }) => s.type === 'stalled');
	expect(step.effects).toEqual([
		expect.objectContaining({ adapter: 'claudeTasks', kind: 'fire', key: `fire:${i.id}` })
	]);
	expect(await titles(i.id)).toContain(
		`Cloud worker woken for ${i.name}: PR #961, its worker went quiet`
	);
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
		'api/ops/ci.ts'
	])
		expect(read(f)).not.toMatch(/kind: 'fire'/);
	for (const f of ['api/ops/worker.ts', 'api/ops/stall-sweep.ts'])
		expect(read(f)).not.toContain("from './forge-outbox'");
	expect(read('api/ops/intent-actor.ts')).toMatch(/kind: 'fire'/);
});
