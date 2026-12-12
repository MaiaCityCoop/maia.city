// G (I-273) Every throughput target is measured: the runner queue. Stage 0 of the throughput roadmap
// ends when no target is blind. A job's runner queue is the time from GitHub creating it to a runner
// starting it; the forge reads the jobs of the newest completed workflow runs only (a bounded sample,
// G-150: one request per run, never the whole window), and harness.metrics answers the count, the
// median and the p80 in seconds. The runner_queue_seconds target is held to that p80, and without a
// forge it stays null, never met by default.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import type { Forge } from '../api/forge';
import type { User } from '../api/identity';

let run: (name: string, input?: object) => Promise<any>;
let setForge: (f: Forge | null) => void = () => {};
useLocal('gate-runner-queue');
let pipeline: typeof import('../api/forge-pipeline');
const person: User = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();

beforeAll(async () => {
	const ops = await import('../api/ops');
	run = (name, input = {}) => ops.runOp(name, input, person);
	({ setForge } = await import('../api/forge'));
	setForge(null);
	pipeline = await import('../api/forge-pipeline');
});
afterAll(async () => {
	setForge(null);
});

test("a job's queue is created to started; a job that never started or was skipped has none", () => {
	const t = Date.parse('2026-12-10T10:00:00Z');
	expect(
		pipeline.jobQueues([
			{ created_at: iso(t), started_at: iso(t + 12_000), conclusion: 'success' },
			{ created_at: iso(t), started_at: iso(t + 40_000), conclusion: 'failure' },
			{ created_at: iso(t), started_at: null, conclusion: null },
			{ created_at: iso(t), started_at: iso(t), conclusion: 'skipped' },
			// GitHub's clocks can put started a hair before created: never a negative queue.
			{ created_at: iso(t + 500), started_at: iso(t), conclusion: 'success' }
		])
	).toEqual([12_000, 40_000, 0]);
});

test('only the newest completed runs are sampled, one request each', () => {
	const { JOB_SAMPLE, sampleRuns } = pipeline;
	const runs = Array.from({ length: JOB_SAMPLE + 10 }, (_, i) => ({
		id: i,
		started: i * 1000,
		ended: i % 7 === 0 ? null : i * 1000 + 500
	}));
	const ids = sampleRuns(runs);
	expect(JOB_SAMPLE).toBeLessThanOrEqual(30);
	expect(ids.length).toBe(JOB_SAMPLE);
	expect(ids.every((id) => runs[id]!.ended !== null)).toBe(true);
	// Newest first: the last run that ended is in, the oldest is not.
	expect(ids[0]).toBe(JOB_SAMPLE + 9);
	expect(ids).not.toContain(1);
});

test('harness.metrics answers the runner queue, and the target is its p80', async () => {
	const now = Date.now();
	const s = 1000;
	setForge({
		check: async () => {},
		pulls: async () => ({}),
		runTimes: async () => [
			{ id: 1, started: now - 50 * 60_000, ended: now - 40 * 60_000, queued: [2 * s, 4 * s] },
			{
				id: 2,
				started: now - 30 * 60_000,
				ended: now - 20 * 60_000,
				queued: [6 * s, 8 * s, 50 * s]
			},
			// Outside the sample: no jobs read, nothing counted.
			{ id: 3, started: now - 10 * 60_000, ended: null }
		]
	});
	const m = await run('harness.metrics', { from: iso(now - H), to: iso(now + 60_000) });
	setForge(null);
	expect(m.runner_queue).toMatchObject({ jobs: 5, median_seconds: 6, p80_seconds: 8 });
	expect(m.runner_queue.source).toMatch(/jobs/);
	const t = m.targets.find((x: any) => x.name === 'runner_queue_seconds');
	expect(t).toMatchObject({ value: 8, rule: '< 30', met: true });
	expect(t.source).not.toMatch(/not measured/);
});

test('without a forge the runner queue is unknown, and its target is null, not met', async () => {
	const now = Date.now();
	const m = await run('harness.metrics', { from: iso(now - H), to: iso(now) });
	expect(m.runner_queue).toMatchObject({ jobs: 0, median_seconds: null, p80_seconds: null });
	const t = m.targets.find((x: any) => x.name === 'runner_queue_seconds');
	expect(t).toMatchObject({ value: null, met: null });
});
