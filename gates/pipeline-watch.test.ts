// Live records advisory evidence once per signal per window.
import { beforeAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { useLocal } from '../test/helpers/local';
import { WHY } from '../api/stall';
import { signalsOf, THRESHOLDS, WINDOW_MS, type WatchFacts } from '../api/watch';
import { recordingForge } from '../test/helpers/fixtures';
let refreshes = 0;
const { run, sql, ctx } = useLocal('gate-pipeline-watch', {
	forge: recordingForge({
		openPulls: async () => {
			refreshes++;
			return [
				{
					number: 932,
					sha: 'a'.repeat(40),
					facts: {
						conflict: true,
						review: false,
						queued: false,
						checks: [],
						pushed_at: '2020-01-01T00:00:00Z'
					}
				}
			];
		}
	}).forge
});
const read = (f: string) => readFileSync(f, 'utf8');
const HOUR = 3_600_000;
let app: { request: (path: string, init?: RequestInit) => Promise<Response> };
/** I-484: only live's own conflict counts, never GitHub's with main. */
const liveConflict = (intent: string, head: string) =>
	sql("insert into delivery.change(intent,head,review,state) values($1,$2,$3,'conflict')", [
		intent,
		head,
		'b'.repeat(64)
	]);
const watch = async (now?: number) => (await import('../api/ops/watch')).watch(ctx, now);
beforeAll(async () => {
	app = (await import('../api/index')).app as never;
});
const quiet: WatchFacts = {
	now: Date.parse('2026-12-10T12:00:00Z'),
	prs: [],
	lost_claims: [],
	outbox: [],
	ceilings: [],
	quality: {
		failed: null,
		conflicts: null,
		expired: null,
		missing: null,
		before: { failed: null, conflicts: null, expired: null }
	}
};

test('each signal is computed from facts by one function, against its threshold in code', () => {
	const now = quiet.now;
	const healthy = signalsOf(quiet);
	expect(healthy.filter((s) => s.crossed)).toEqual([]);
	expect(healthy.map((s) => s.name)).toEqual(
		expect.arrayContaining([
			'claims_expired',
			'pr_unworked',
			'conflict_untaken',
			'red_unfixed',
			'outbox_waiting:github',
			'outbox_waiting:postmark',
			'snapshot_failed',
			'snapshot_conflicts',
			'snapshot_expired',
			'snapshot_missing'
		])
	);
	for (const s of healthy) expect(typeof s.threshold).toBe('number');

	const off = signalsOf({
		now,
		prs: [
			{
				intent: 'i-1',
				name: 'I-1',
				pr: 901,
				why: 'Live could not compose the reviewed revision',
				pushed_at: now - 3 * HOUR
			},
			{ intent: 'i-2', name: 'I-2', pr: 902, why: 'ci failure', pushed_at: now - 3 * HOUR },
			// I-484: live refusing the checks is no conflict.
			{ intent: 'i-6', name: 'I-6', pr: 906, why: WHY.refused, pushed_at: now - 3 * HOUR },
			{
				intent: 'i-3',
				name: 'I-3',
				pr: 903,
				why: 'no recent push',
				pushed_at: now - 5 * HOUR
			},
			// Fresh: recent push, so it is not stalled yet.
			{ intent: 'i-4', name: 'I-4', pr: 904, why: 'ci failure', pushed_at: now - 10 * 60_000 },
			{ intent: 'i-5', name: 'I-5', pr: 905, why: null, pushed_at: now - 9 * HOUR }
		],
		lost_claims: Array.from({ length: THRESHOLDS.claims_expired + 1 }, (_, k) => ({
			intent: `c-${k}`,
			name: `I-${100 + k}`
		})),
		outbox: [
			{ adapter: 'github', created_at: now - 45 * 60_000 },
			{ adapter: 'postmark', created_at: now - 60_000 }
		],
		ceilings: [
			{ name: 'github_writes_per_hour', used: 390, limit: 400, use: 0.975 },
			{ name: 'actions_at_once', used: 3, limit: 20, use: 0.15 },
			{ name: 'neon_schedule_missed', used: null, limit: 0, use: null }
		],
		quality: {
			failed: 2,
			conflicts: 1,
			expired: 1,
			missing: ['G-10'],
			before: { failed: 1, conflicts: 1, expired: 0 }
		}
	});
	const by = Object.fromEntries(off.map((s) => [s.name, s]));
	expect(by.conflict_untaken).toMatchObject({ value: 1, crossed: true, about: ['i-1'] });
	expect(by.red_unfixed).toMatchObject({ value: 2, crossed: true, about: ['i-2', 'i-6'] });
	expect(by.pr_unworked).toMatchObject({ value: 1, crossed: true, about: ['i-3'] });
	expect(by.claims_expired.crossed).toBe(true);
	expect(by.claims_expired.about).toHaveLength(THRESHOLDS.claims_expired + 1);
	expect(by.claims_expired.evidence).toContain('I-100');
	expect(by['outbox_waiting:github']).toMatchObject({ value: 45, crossed: true });
	expect(by['outbox_waiting:postmark']).toMatchObject({ value: 1, crossed: false });
	expect(by['ceiling:github_writes_per_hour'].crossed).toBe(true);
	expect(by['ceiling:actions_at_once'].crossed).toBe(false);
	// Unknown is not healthy and not crossed: it says unknown.
	expect(by['ceiling:neon_schedule_missed']).toMatchObject({ value: null, crossed: false });
	for (const s of healthy.filter((s) => s.name.startsWith('snapshot_'))) expect(s.value).toBeNull();
	expect(by.snapshot_failed).toMatchObject({ value: 1, crossed: true });
	expect(by.snapshot_conflicts).toMatchObject({ value: 0, crossed: false });
	expect(by.snapshot_expired.crossed).toBe(true);
	expect(by.snapshot_missing).toMatchObject({ value: 1, crossed: true, evidence: 'G-10' });
	expect(by.conflict_untaken.evidence).toContain('#901');
});

test('a crossed threshold traces on the intent concerned and records the signal once per window', async () => {
	const { id } = await run('intent.create', { title: 'Has a stalled PR' });
	await run('intent.update', { intent: id, pr_number: 931 });
	const pushed = new Date(Date.now() - 4 * HOUR).toISOString();
	const head = '9'.repeat(40);
	await liveConflict(id, head);
	await sql(`INSERT INTO pr_facts (pr_number, head_sha, facts) VALUES ($1, $3, $2::jsonb)`, [
		931,
		JSON.stringify({
			conflict: true,
			review: false,
			queued: false,
			checks: [{ name: 'ci', state: 'passed' }],
			draft: false,
			labels: [],
			pushed_at: pushed,
			changes_requested: false
		}),
		head
	]);

	const now = Date.now();
	const first = await watch(now);
	expect(first.crossed).toContain('conflict_untaken');
	expect(first.recorded).toContain('conflict_untaken');
	const traced = () =>
		sql(
			`SELECT t.title, t.subject, t.description FROM trace t JOIN ref r ON r.from_id = t.id AND r.rel = 'about'
		 WHERE r.to_id = $1 AND t.subject = 'watch:conflict_untaken'`,
			[id]
		);
	expect(await traced()).toHaveLength(1);
	expect(JSON.stringify(await traced())).toContain('#931');

	// Still crossed an hour later: no second record.
	const again = await watch(now + HOUR);
	expect(again.crossed).toContain('conflict_untaken');
	expect(again.recorded).toEqual([]);
	expect(await traced()).toHaveLength(1);

	// After the window another record is due.
	const later = await watch(now + WINDOW_MS + HOUR);
	expect(later.recorded).toContain('conflict_untaken');
	expect(await traced()).toHaveLength(2);
	expect(await sql('select key from forge_outbox')).toEqual([]);
});

test('pipeline.health answers each signal, its threshold and its last value', async () => {
	const h = await run('pipeline.health');
	expect(h.window_hours).toBe(WINDOW_MS / HOUR);
	const c = h.signals.find((s: { name: string }) => s.name === 'conflict_untaken');
	expect(c).toMatchObject({ threshold: THRESHOLDS.conflict_untaken, value: 1, crossed: true });
	expect(typeof c.measured_at).toBe('string');
	expect(h.signals.find((s: { name: string }) => s.name === 'snapshot_failed')).toBeTruthy();
});

test('health shows only the latest watch cycle and retains retired evidence', async () => {
	await sql(`INSERT INTO watch_signal(name,position,value,threshold,crossed,evidence,measured_at)
 VALUES ('ceiling:worker_fires_per_hour',1,12,1,true,'historical',now()-interval '1 day')`);
	const now = Date.now();
	await watch(now);
	const { signals } = await run('pipeline.health');
	expect(signals.map((s: { name: string }) => s.name)).toContain('conflict_untaken');
	expect(signals.map((s: { name: string }) => s.name)).not.toContain(
		'ceiling:worker_fires_per_hour'
	);
	expect(
		await sql("select evidence from watch_signal where name='ceiling:worker_fires_per_hour'")
	).toEqual([{ evidence: 'historical' }]);
});

test('the actor clock samples stalled PRs once per ten-minute slot and shares it with manual calls', async () => {
	const neon = (await import('../neon')).default;
	expect(
		Object.values(neon.triggers ?? {})
			.filter((t) => t.type === 'schedule')
			.map((t) => t.functionPath)
	).toEqual(['/jobs/actors']);
	const request = (job: string) => app.request('/jobs/' + job, { method: 'POST' });
	const advance = async (seconds: number) =>
		sql('update job_slot set at=at-make_interval(secs=>$1)', [seconds]);
	const reading = async () =>
		(await run('pipeline.health')).signals.find(
			(s: { name: string }) => s.name === 'conflict_untaken'
		);
	await sql("delete from watch_signal where name='conflict_untaken'");
	const count = async () =>
		(await sql("select count(*)::int as n from trace where subject='watch:conflict_untaken'"))[0].n;
	const { id } = await run('intent.create', { title: 'Refreshed stall' });
	await run('intent.update', { intent: id, pr_number: 932 });
	await liveConflict(id, 'a'.repeat(40));
	const before = await count();
	expect((await request('actors')).status).toBe(200);
	const first = await reading();
	expect(first).toMatchObject({ crossed: true, evidence: expect.stringContaining('#932') });
	expect(await count()).toBe(before + 1);
	await advance(540);
	expect((await request('actors')).status).toBe(200);
	expect((await request('watch')).status).toBe(429);
	expect(await reading()).toEqual(first);
	expect(refreshes).toBe(1);
	await advance(61);
	const [pass, manual] = await Promise.all([request('actors'), request('watch')]);
	expect(pass.status).toBe(200);
	expect([200, 429]).toContain(manual.status);
	expect(refreshes).toBe(2);
	expect((await reading()).measured_at).not.toBe(first.measured_at);
	expect(await count()).toBe(before + 1);
	expect((await request('watch')).status).toBe(429);
	await advance(601);
	const res = await request('watch');
	expect(res.status).toBe(200);
	expect(await res.json()).toMatchObject({
		crossed: expect.any(Array),
		recorded: expect.any(Array)
	});
});

test("the watcher's limits are in cloud/worker.md and the Flows page shows the health card", () => {
	const worker = read('cloud/worker.md');
	expect(worker).toMatch(/never[^.]*sign/i);
	expect(worker).toContain('pipeline.health');
	expect(worker).toMatch(/never loosen a gate/i);
	expect(read('src/lib/PipelinePanel.svelte')).toContain("'pipeline.health'");
	expect(read('src/lib/Flows.svelte')).toContain('<PipelinePanel />');
	expect(read('src/lib/Dashboard.svelte')).not.toMatch(/pipeline\.health|harness\.metrics/);
});
