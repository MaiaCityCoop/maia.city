import { seedVerdict, historicalPR } from '../test/helpers/historical';
// G (I-274) Throughput numbers. Stage 0 of the throughput roadmap (I-273): before any limit is
// raised, harness.metrics says how many intents move per day, how long each stage takes, what a
// merge costs, and how close every hard ceiling is, each number naming where it comes from. The
// Dashboard's Throughput card names the nearest ceiling.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Forge } from '../api/forge';
import { throughputLines } from '../src/lib/throughput';
import { activeGate } from '../test/helpers/active-gate';
import { gateDef, recordingForge } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const { run, ctx, sql, actors } = useLocal('gate-throughput');
const person = actors.admin;
const H = 3_600_000;

let setForge: (f: Forge | null) => void = () => {};
beforeAll(async () => {
	({ setForge } = await import('../api/forge'));
	setForge(null);
});
afterAll(() => setForge(null));

async function record(intent: string, kind: string, title: string, at: number) {
	const id = crypto.randomUUID();
	await sql(`INSERT INTO trace (id, kind, title, actor, at) VALUES ($1, $2, $3, 'test', $4)`, [
		id,
		kind,
		title,
		new Date(at).toISOString()
	]);
	await sql(`INSERT INTO ref (from_id, rel, to_id) VALUES ($1, 'about', $2)`, [id, intent]);
}
async function intent(title: string) {
	return (await run('intent.create', { title })).id as string;
}
const iso = (ms: number) => new Date(ms).toISOString();

test('time in every stage, merges and lives per day, and workers at once, from the trace', async () => {
	const t0 = Date.parse('2025-03-01T00:00:00Z');
	// One intent walks every stage: 1 h waiting, 2 h define, 3 h working, 4 h PR open, 5 h to the
	// proposal, 6 h to signed, 7 h to live.
	const a = await intent('A');
	const marks: [string, string, number][] = [
		['decided', 'Delegated to claude', 0],
		['note', 'Claimed by Claude', 1],
		['state', 'idea -> defined', 3],
		['note', 'PR #41 linked by its title', 6],
		['state', 'working -> merged', 10],
		['state', 'merged -> proposal', 15],
		['state', 'proposal -> shipping', 21],
		['state', 'shipping -> live', 28]
	];
	for (const [kind, title, h] of marks) await record(a, kind, title, t0 + h * H);
	// A second one overlaps A's work: claimed at 2 h, merged at 4 h (PR opened by delegation clear).
	const b = await intent('B');
	await record(b, 'note', 'Claimed by Claude', t0 + 2 * H);
	await record(b, 'note', 'Delegation cleared: PR #42 opened', t0 + 3 * H);
	await record(b, 'state', 'working -> merged', t0 + 4 * H);
	const m = await run('harness.metrics', { from: iso(t0), to: iso(t0 + 2 * 24 * H) });
	expect(m.flow.merged).toBe(2);
	expect(m.flow.live).toBe(1);
	expect(m.flow.merged_per_day).toBe(1);
	expect(m.flow.live_per_day).toBe(0.5);
	const median = (k: string) => m.flow.stages[k].median_hours;
	expect(Object.keys(m.flow.stages)).toEqual([
		'waiting',
		'define',
		'working',
		'pr_open',
		'to_proposal',
		'to_signed',
		'to_live'
	]);
	expect(median('waiting')).toBe(1);
	expect(median('define')).toBe(2);
	expect(median('working')).toBe(3);
	expect(m.flow.stages.pr_open).toEqual({ count: 2, median_hours: 1, p80_hours: 4 });
	expect(median('to_proposal')).toBe(5);
	expect(median('to_signed')).toBe(6);
	expect(median('to_live')).toBe(7);
	// A works 1 h..10 h, B 2 h..4 h: two at once at the peak, 11 worker-hours over 48 h.
	expect(m.flow.workers.peak).toBe(2);
	expect(m.flow.workers.average).toBe(0.23);
	expect(m.flow.source).toMatch(/trace/);
});

test('cost per merge: verdicts, CI minutes, worker minutes and fix rounds', async () => {
	const now = Date.now();
	const g = await activeGate(
		person,
		gateDef('gates/probe.test.ts', { title: 'probe', scope: 'global' })
	);
	const pr = historicalPR(7, 'c'.repeat(40), 'r7');
	for (const v of [0, 1, 1, 1])
		await seedVerdict(ctx, { gate_id: g.id, def_hash: g.def_hash, value: v }, pr);
	const c = await intent('C');
	await record(c, 'note', 'Claimed by Claude', now - 50 * 60_000);
	await record(c, 'note', 'Fix round 1: lint', now - 30 * 60_000);
	await record(c, 'state', 'working -> merged', now - 20 * 60_000);
	const d = await intent('D');
	await record(d, 'note', 'Claimed by Claude', now - 40 * 60_000);
	await record(d, 'state', 'working -> merged', now - 30 * 60_000);
	// GitHub's run timing, through the forge: 30 and 50 minutes, overlapping, one still running.
	setForge(
		recordingForge({
			runTimes: async () => [
				{ id: 1, started: now - 60 * 60_000, ended: now - 30 * 60_000 },
				{ id: 2, started: now - 55 * 60_000, ended: now - 5 * 60_000 },
				{ id: 3, started: now - 50 * 60_000, ended: null }
			]
		}).forge
	);
	const m = await run('harness.metrics', { from: iso(now - H), to: iso(now + 60_000) });
	setForge(null);
	expect(m.cost_per_merge.merges).toBe(2);
	expect(m.cost_per_merge.gate_verdicts).toBe(2);
	expect(m.cost_per_merge.ci_minutes).toBe(40);
	expect(m.cost_per_merge.worker_minutes).toBe(20);
	expect(m.cost_per_merge.fix_rounds).toBe(0.5);
	expect(m.cost_per_merge.source).toMatch(/GitHub/);
	const actions = m.ceilings.find((x: any) => x.name === 'actions_at_once');
	expect(actions.used).toBe(3);
});

test('without a forge, CI minutes and Actions say they are unknown, not zero', async () => {
	const now = Date.now();
	const m = await run('harness.metrics', { from: iso(now - H), to: iso(now) });
	expect(m.cost_per_merge.ci_minutes).toBeNull();
	expect(m.ceilings.find((x: any) => x.name === 'actions_at_once').used).toBeNull();
});

test('every ceiling with its use, from the outbox; the nearest is named', async () => {
	const now = Date.now();
	const at = (minAgo: number) => iso(now - minAgo * 60_000);
	// 12 fires in the last hour (30 a task, 90 in all), 45 GitHub writes within one minute (limit 60), and two
	// writes GitHub refused at least once.
	for (let i = 0; i < 12; i++)
		await sql(
			`INSERT INTO forge_outbox (key, kind, adapter, body, sent_at, created_at)
			 VALUES ($1, 'fire', 'claudeTasks', '{}'::jsonb, $2, $2)`,
			[`fire:${i}`, at(10 + i)]
		);
	for (let i = 0; i < 45; i++)
		await sql(
			`INSERT INTO forge_outbox (key, kind, adapter, body, sent_at, created_at, attempts)
			 VALUES ($1, 'check', 'github', '{}'::jsonb, $2, $2, $3)`,
			[`check:${i}`, iso(now - 5 * 60_000 + i * 100), i < 2 ? 1 : 0]
		);
	const m = await run('harness.metrics', { from: iso(now - H), to: iso(now + 1000) });
	const c = (name: string) => m.ceilings.find((x: any) => x.name === name);
	expect(c('worker_fires_per_hour')).toMatchObject({ used: 12, limit: 90 });
	expect(c('claude_task_per_hour')).toMatchObject({ used: 12, limit: 30, use: 0.4 });
	expect(c('claude_account_per_hour')).toMatchObject({ used: 12, limit: 100 });
	expect(c('github_writes_per_minute')).toMatchObject({ used: 45, limit: 60, use: 0.75 });
	expect(c('github_writes_per_hour')).toMatchObject({ used: 45, limit: 400 });
	expect(c('github_writes_per_minute').refused).toBe(2);
	expect(c('neon_schedule_missed')).toMatchObject({ used: null });
	for (const x of m.ceilings) expect(x.source.length).toBeGreaterThan(0);
	expect(m.nearest).toBe('github_writes_per_minute');
	// The card names the nearest ceiling and its use.
	const lines = throughputLines(m);
	expect(lines.some((l) => /GitHub writes a minute/.test(l) && /75%/.test(l))).toBe(true);
});
