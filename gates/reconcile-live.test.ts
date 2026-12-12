// G (I-252) The healing pass runs inside live, on Neon's schedule, its actions through the outbox.
// 2026-12-09: reconcile.yml woke itself through live's webhook (2,500+ runs in an hour) and had to
// be switched off, so nothing healed the pipeline. Now live runs the pass itself:
//   - it reads the facts through the forge and plans with the one planner the script uses;
//   - a missing run on a settled head is started, a hung run cancelled, a dropped run re-run, an
//     environment serving the wrong commit redeployed, a green stuck promotion landed and a revert
//     that can never land dropped: each exactly one heal write through the outbox;
//   - an alarm is logged, never sent to GitHub;
//   - while GitHub refuses, the heals wait merged by action: a second pass adds no write and asks
//     GitHub nothing;
//   - I-266: the pipeline actor runs it: its tick surveys, its plan is one heal effect each, and
//     the engine's one schedule (/jobs/actors) ticks it.
import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test';
import { useNetwork } from '../api/services/transport';
import { existsSync, readFileSync } from 'node:fs';
import type { Forge } from '../api/forge';
import type { User } from '../api/identity';
import type { Action, Facts } from '../api/reconcile';
import { recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-heal', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
let setForge: (f: Forge | null) => void = () => {};
let engine: typeof import('../api/ops/actors');

const MIN = 60_000;
const now = Date.now();
const facts = (): Pick<Facts, 'branches' | 'prs' | 'runs'> => ({
	branches: [
		{ name: 'main', sha: 'm1', at: now - 30 * MIN },
		{ name: 'next', sha: 'n1', at: now - 30 * MIN },
		{ name: 'live', sha: 'l1', at: now - 30 * MIN }
	],
	prs: [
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
		{
			number: 6,
			sha: 'p6',
			at: now - 30 * MIN,
			base: 'main',
			head: 'revert/I-9',
			state: 'DIRTY',
			opened: now - 30 * MIN,
			passed: []
		}
	],
	runs: [
		// main: CI ran, the gates never did.
		{
			id: 1,
			workflow: 'ci',
			sha: 'm1',
			status: 'completed',
			conclusion: 'success',
			created: now - 29 * MIN
		},
		// next: its gates hang; live: its gates were dropped.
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
		},
		// the revert's own gates really failed.
		{
			id: 4,
			workflow: 'gates',
			sha: 'p6',
			status: 'completed',
			conclusion: 'failure',
			created: now - 29 * MIN
		},
		{
			id: 5,
			workflow: 'ci',
			sha: 'p6',
			status: 'completed',
			conclusion: 'success',
			created: now - 29 * MIN
		}
	]
});

const healed: Action[] = [];
let refuse = false;
const { forge } = recordingForge({
	pipelineFacts: async () => facts(),
	heal: async (a) => {
		healed.push(a);
		if (refuse) throw new Error('github /repos/o/r/actions: 403');
	}
});

// No network in a gate: next's /health answers 503, so its served commit is unknown.
beforeAll(() => {
	useNetwork(async (url) => {
		if (url.pathname.endsWith('/health')) return new Response('', { status: 503 });
		throw new Error(`no network in this gate: ${url.href}`);
	});
});
const { ctx, sql } = useLocal('gate-reconcile-live', { as: admin });
beforeAll(async () => {
	({ setForge } = await import('../api/forge'));
	engine = await import('../api/ops/actors');
});
afterEach(async () => {
	healed.length = 0;
	refuse = false;
	setForge(null);
	await sql('DELETE FROM forge_outbox');
	await sql('DELETE FROM actor_message');
	await sql('DELETE FROM actor');
});

/** One healing pass: the pipeline actor's tick, engine passes until its survey's plan is sent. */
async function pass() {
	await engine.send(ctx, { kind: 'pipeline', key: 'main', type: 'tick', payload: {} });
	for (let i = 0; i < 3; i++) {
		await sql('UPDATE forge_outbox SET not_before = now() WHERE sent_at IS NULL AND attempts = 0');
		await engine.run(ctx, { budgetMs: 10_000 });
	}
	const [n] = await sql(`SELECT count(*)::int AS n FROM forge_outbox WHERE kind = 'heal'`);
	return { sent: n.n as number };
}
afterAll(() => {
	useNetwork(null);
});

const has = (a: Partial<Action>) =>
	healed.some((h) => Object.entries(a).every(([k, v]) => (h as never)[k] === v));

test('each thing the pipeline misses becomes exactly one heal write', async () => {
	setForge(forge);
	const done = await pass();
	expect(has({ do: 'dispatch', workflow: 'gates', ref: 'main' })).toBe(true);
	expect(has({ do: 'cancel', run: 2 })).toBe(true);
	expect(has({ do: 'rerun', run: 3 })).toBe(true);
	// next's /health is unreachable here and live serves no commit: both are redeployed.
	expect(has({ do: 'dispatch', workflow: 'deploy', ref: 'next' })).toBe(true);
	expect(has({ do: 'dispatch', workflow: 'deploy', ref: 'live' })).toBe(true);
	expect(has({ do: 'promote', to: 'next', sha: 'p5' })).toBe(true);
	expect(has({ do: 'drop', pr: 6 })).toBe(true);
	const keys = healed.map((h) => JSON.stringify(h));
	expect(new Set(keys).size).toBe(keys.length);
	expect(done.sent).toBe(healed.length);
	expect(healed.some((h) => (h as { do: string }).do === 'alarm')).toBe(false);
});

test('while GitHub refuses, a second pass adds no write and asks GitHub nothing', async () => {
	setForge(forge);
	refuse = true;
	await pass();
	const asked = healed.length;
	const [before] = await sql(
		`SELECT count(*)::int AS n FROM forge_outbox WHERE sent_at IS NULL AND kind = 'heal'`
	);
	await pass();
	const [after] = await sql(
		`SELECT count(*)::int AS n FROM forge_outbox WHERE sent_at IS NULL AND kind = 'heal'`
	);
	expect(after.n).toBe(before.n);
	expect(healed.length).toBe(asked);
});

test('without a forge the pass does nothing', async () => {
	expect(await pass()).toEqual({ sent: 0 });
	expect(healed).toEqual([]);
});

test('one planner: live runs the only copy of the pass (I-319)', () => {
	expect(existsSync('scripts/reconcile.ts')).toBe(false);
	// I-266: the pipeline actor plans with it.
	expect(readFileSync('api/ops/pipeline-actor.ts', 'utf8')).toMatch(/= reconcile\(/);
});

test("the engine's schedule runs the pass: the pipeline actor ticks every 10 minutes", async () => {
	// I-335: neon.ts schedules the JOBS table; the actor engine's pass is its every-minute row.
	expect((await import('../neon')).default.triggers?.actors?.functionPath).toBe('/jobs/actors');
	const { ticking } = await import('../api/actors');
	expect(ticking()).toContainEqual({ kind: 'pipeline', every_s: 600, deploy: false });
});
