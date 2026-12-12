// G (I-266) The pipeline runs on actors: a `pipeline` actor heals, a `pr` actor switches auto-merge.
// 2026-12-10: the healing pass was a job of its own (/jobs/reconcile on its own Neon schedule) and a
// PR's auto-merge a write github-events.ts sent itself, so neither left a step in the one trace and
// the flow view could not show them. Now:
//   - a `pipeline` actor (key main) ticks every 10 minutes; its tick surveys the pipeline through the
//     github adapter (branch heads, open PRs, runs, served commits; the open PRs' facts read again,
//     stalled work swept, rulesets and provenance checked), and the survey's answer comes back as a
//     message the pure handler plans with the one planner (api/reconcile.ts): each heal one effect;
//   - a promotion that cannot merge is an alarm in the step's own words, in the trace;
//   - a `pr` actor per PR (key its number) hears GitHub's pull_request deliveries and switches a
//     ready PR's auto-merge on as its effect; a closed PR's actor is closed;
//   - /jobs/reconcile, its route, its Neon schedule and api/ops/reconcile-live.ts are gone: the
//     engine's one schedule (/jobs/actors) runs both actors.
import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import type { Forge } from '../api/forge';
import type { User } from '../api/identity';
import type { OpContext } from '../api/ops/registry';
import type { Action, Facts } from '../api/reconcile';

const admin: User = { id: 'u-pipe', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const REPO = 'MaiaCityCoop/maia.city';
const MIN = 60_000;
let ctx: OpContext;
let sql: (q: string, p?: unknown[]) => Promise<any[]>;
let stop = async () => {};
let setForge: (f: Forge | null) => void = () => {};
let engine: typeof import('../api/ops/actors');
let actors: typeof import('../api/actors');
let app: { request: (path: string, init?: RequestInit) => Promise<Response> };

const now = Date.now();
const facts = (): Pick<Facts, 'branches' | 'prs' | 'runs'> => ({
	branches: [
		{ name: 'main', sha: 'm1', at: now - 30 * MIN },
		{ name: 'next', sha: 'n1', at: now - 30 * MIN },
		{ name: 'live', sha: 'l1', at: now - 30 * MIN }
	],
	prs: [
		// A green promotion that missed its auto-merge: landed.
		{
			number: 5,
			sha: 'p5',
			at: now - 30 * MIN,
			base: 'next',
			head: 'promote/next-m1',
			state: 'CLEAN',
			opened: now - 5 * MIN,
			passed: []
		},
		// A promotion that cannot merge for 20 minutes: an alarm.
		{
			number: 8,
			sha: 'p8',
			at: now - 30 * MIN,
			base: 'live',
			head: 'promote/live-n1',
			state: 'BLOCKED',
			opened: now - 20 * MIN,
			passed: []
		}
	],
	runs: [
		{
			id: 1,
			workflow: 'ci',
			sha: 'm1',
			status: 'completed',
			conclusion: 'success',
			created: now - 29 * MIN
		},
		{
			id: 2,
			workflow: 'gates',
			sha: 'n1',
			status: 'in_progress',
			conclusion: null,
			created: now - 60 * MIN
		},
		{
			id: 3,
			workflow: 'gates',
			sha: 'l1',
			status: 'completed',
			conclusion: 'cancelled',
			created: now - 29 * MIN
		}
	]
});

const healed: Action[] = [];
const switched: number[] = [];
const forge: Forge = {
	check: async () => {},
	pulls: async () => ({}),
	pipelineFacts: async () => facts(),
	heal: async (a) => void healed.push(a),
	autoMerge: async (pr) => {
		switched.push(pr.number);
		return 'enabled';
	}
};

const realFetch = globalThis.fetch;

beforeAll(async () => {
	// No network in a gate: next's /health answers 503, so its served commit is unknown.
	globalThis.fetch = (async (url: string | URL, init?: RequestInit) =>
		String(url).endsWith('/health')
			? new Response('', { status: 503 })
			: realFetch(url, init)) as typeof fetch;
	const { startLocal } = await import('../api/local');
	const local = await startLocal({
		dataDir: 'memory://',
		apiUrl: 'http://localhost:0',
		filesDir: `/tmp/maia-gate-pipeline-actors-${process.pid}`
	});
	stop = local.stop;
	ctx = (await import('../api/ops')).contextFor(admin);
	sql = (q, p = []) => ctx.db.query(q, p);
	({ setForge } = await import('../api/forge'));
	engine = await import('../api/ops/actors');
	actors = await import('../api/actors');
	app = (await import('../api/index')).app as never;
});
afterEach(async () => {
	healed.length = 0;
	switched.length = 0;
	setForge(null);
	await sql('DELETE FROM forge_outbox');
	await sql('DELETE FROM actor_message');
	await sql('DELETE FROM actor');
});
afterAll(async () => {
	globalThis.fetch = realFetch;
	await stop();
});

/** Engine passes until nothing more is due (a survey's answer comes back on the next one). */
async function settle() {
	for (let i = 0; i < 4; i++) {
		await sql('UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL');
		await engine.run(ctx, { budgetMs: 10_000 });
	}
}

const has = (a: Partial<Action>) =>
	healed.some((h) => Object.entries(a).every(([k, v]) => (h as never)[k] === v));

test('both actors are declared; the pipeline ticks every 10 minutes through the github adapter', () => {
	const kinds = actors.declarations();
	const pipeline = kinds.find((k) => k.kind === 'pipeline');
	const pr = kinds.find((k) => k.kind === 'pr');
	expect(pipeline?.effects).toEqual(['github']);
	expect(pipeline?.tick).toEqual({ every_s: 600 });
	expect(Object.keys(pipeline?.messages ?? {}).sort()).toEqual(['survey', 'tick']);
	expect(pr?.effects).toEqual(['github']);
	expect(pr?.states).toEqual(['open', 'merging', 'closed']);
	expect(actors.ticking()).toContainEqual({ kind: 'pipeline', every_s: 600, deploy: false });
});

test("the pipeline's tick surveys, and its answer is planned into exactly one heal per miss", async () => {
	setForge(forge);
	await engine.send(ctx, { kind: 'pipeline', key: 'main', type: 'tick', payload: {} });
	await settle();
	expect(has({ do: 'dispatch', workflow: 'gates', ref: 'main' })).toBe(true);
	expect(has({ do: 'cancel', run: 2 })).toBe(true);
	expect(has({ do: 'rerun', run: 3 })).toBe(true);
	expect(has({ do: 'dispatch', workflow: 'deploy', ref: 'next' })).toBe(true);
	expect(has({ do: 'promote', to: 'next', sha: 'p5' })).toBe(true);
	const keys = healed.map((h) => JSON.stringify(h));
	expect(new Set(keys).size).toBe(keys.length);
	// Each step is in the one trace, the survey's plan in words, its alarm named.
	const steps = await sql(
		`SELECT title FROM trace WHERE kind = 'step' AND subject = 'pipeline:main' ORDER BY at`
	);
	expect(steps.length).toBeGreaterThanOrEqual(2);
	const plan = steps.map((s) => s.title as string).find((t) => t.includes('heal'));
	expect(plan).toMatch(/alarm/);
	expect(plan).toContain('#8');
});

test('without a forge (next, a session) the tick asks nothing and plans nothing', async () => {
	await engine.send(ctx, { kind: 'pipeline', key: 'main', type: 'tick', payload: {} });
	await settle();
	expect(healed).toEqual([]);
	expect(await sql(`SELECT kind FROM forge_outbox`)).toEqual([]);
	const steps = await sql(
		`SELECT title FROM trace WHERE kind = 'step' AND subject = 'pipeline:main'`
	);
	expect(steps.map((s) => s.title)).toContain('Surveys the pipeline');
});

test("a PR's actor switches a ready PR's auto-merge on, and is closed with the PR", async () => {
	setForge(forge);
	const events = await import('../api/ops/github-events');
	const delivery = (action: string, draft = false) => ({
		action,
		pull_request: {
			number: 91,
			node_id: 'PR_node91',
			draft,
			base: { ref: 'main' },
			head: { sha: 'a'.repeat(40), ref: 'avenMAIA/i-91', repo: { full_name: REPO } }
		}
	});
	const state = async () =>
		(await sql(`SELECT state FROM actor WHERE kind = 'pr' AND key = '91'`))[0]?.state;
	await events.applyDelivery(ctx, 'pa-1', 'pull_request', delivery('opened', true) as never);
	expect(await state()).toBe('open');
	expect(switched).toEqual([]);
	await events.applyDelivery(ctx, 'pa-2', 'pull_request', delivery('ready_for_review') as never);
	expect(await state()).toBe('merging');
	expect(switched).toEqual([91]);
	await events.applyDelivery(ctx, 'pa-3', 'pull_request', delivery('closed') as never);
	expect(await state()).toBe('closed');
	const steps = await sql(`SELECT 1 FROM trace WHERE kind = 'step' AND subject = 'pr:91'`);
	expect(steps.length).toBe(3);
});

test('/jobs/reconcile, its schedule and its job are gone: the engine runs the pipeline', async () => {
	expect(existsSync('api/ops/reconcile-live.ts')).toBe(false);
	expect(readFileSync('neon.ts', 'utf8')).not.toContain('/jobs/reconcile');
	expect(readFileSync('api/ops/job-runs.ts', 'utf8')).not.toContain('/jobs/reconcile');
	expect(Object.keys((await import('../api/jobs')).JOBS)).not.toContain('/jobs/reconcile');
	expect((await app.request('/jobs/reconcile', { method: 'POST' })).status).toBe(404);
});
