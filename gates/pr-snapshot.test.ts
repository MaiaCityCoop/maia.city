// G (I-319) One PR snapshot. A PR's checks were read in four places (api/forge.ts,
// api/forge-pipeline.ts, scripts/reconcile.ts, scripts/wait-pr.ts) and counted differently: the
// webhook's facts passed a SKIPPED or NEUTRAL check, the healing pass's `passed` did not, so a
// promotion whose skipped check GitHub accepts was named as missing it. Now one GraphQL fragment
// in api/forge.ts and one classifier (api/checks.ts checkState) feed both the webhook's refresh and
// the healing pass, the pass stores every open PR's snapshot in pr_facts, wait-pr reads that
// snapshot from live instead of GitHub, and scripts/reconcile.ts is gone.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import type { User } from '../api/identity';

const read = (f: string) => readFileSync(f, 'utf8');
const code = execFileSync('git', ['ls-files', 'api', 'scripts', 'src'], { encoding: 'utf8' })
	.split('\n')
	.filter((f) => /\.(ts|svelte)$/.test(f) && existsSync(f));

const run = (name: string, status: string, conclusion: string | null) => ({
	name,
	status,
	conclusion
});
const pull = {
	number: 42,
	headRefOid: 'a'.repeat(40),
	updatedAt: '2026-12-10T10:00:00Z',
	createdAt: '2026-12-10T09:00:00Z',
	baseRefName: 'next',
	headRefName: 'promote/next-abc',
	mergeStateStatus: 'BLOCKED',
	mergeable: 'MERGEABLE',
	reviewDecision: null,
	isInMergeQueue: false,
	commits: {
		nodes: [
			{
				commit: {
					statusCheckRollup: {
						contexts: {
							nodes: [
								run('ci', 'COMPLETED', 'SUCCESS'),
								run('e2e', 'COMPLETED', 'SKIPPED'),
								run('lint', 'COMPLETED', 'NEUTRAL'),
								run('gates / gates', 'COMPLETED', 'FAILURE'),
								run('maia judge', 'IN_PROGRESS', null),
								{ context: 'maia ci', state: 'SUCCESS' },
								{ context: 'deploy', state: 'EXPECTED' },
								{ context: 'old', state: 'ERROR' }
							]
						}
					}
				}
			}
		]
	}
};

test('one classifier: SKIPPED and NEUTRAL pass, a pending status runs, the rest fail', async () => {
	const { checkState } = await import('../api/checks');
	const states = pull.commits.nodes[0]!.commit.statusCheckRollup.contexts.nodes.map(checkState);
	expect(states).toEqual([
		{ name: 'ci', state: 'passed' },
		{ name: 'e2e', state: 'passed' },
		{ name: 'lint', state: 'passed' },
		{ name: 'gates / gates', state: 'failed' },
		{ name: 'maia judge', state: 'running' },
		{ name: 'maia ci', state: 'passed' },
		{ name: 'deploy', state: 'running' },
		{ name: 'old', state: 'failed' }
	]);
});

test("the healing pass's passed checks are the snapshot's: one count for both paths", async () => {
	const { openPr } = await import('../api/forge');
	const pr = openPr(pull);
	expect(pr.passed).toEqual(['ci', 'e2e', 'lint', 'maia ci']);
	expect(pr.facts?.checks.filter((c) => c.state === 'passed').map((c) => c.name)).toEqual(
		pr.passed
	);
	expect(pr).toMatchObject({ number: 42, sha: 'a'.repeat(40), base: 'next', state: 'BLOCKED' });
	expect(pr.facts?.base).toBe('next');
});

test('one file reads PR check rollups, and no script re-reads the pass', () => {
	expect(code.filter((f) => /statusCheckRollup|check-runs?/.test(read(f)))).toEqual([
		'api/forge.ts'
	]);
	expect(existsSync('scripts/reconcile.ts')).toBe(false);
	expect(existsSync('scripts/gh.ts')).toBe(false);
	expect(read('scripts/wait-pr.ts')).toMatch(/\/pr\//);
});

let stop = async () => {};
let app: { request: (path: string, init?: RequestInit) => Promise<Response> };
let sql: (q: string, p?: unknown[]) => Promise<Record<string, unknown>[]>;
let ctx: never;
const admin: User = { id: 'u-snap', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };

beforeAll(async () => {
	const { startLocal } = await import('../api/local');
	const local = await startLocal({
		dataDir: 'memory://',
		apiUrl: 'http://localhost:0',
		filesDir: `/tmp/maia-pr-snapshot-${process.pid}`
	});
	stop = local.stop;
	sql = (q, p = []) => local.adapters.db.query(q, p);
	app = (await import('../api/index')).app as never;
	ctx = (await import('../api/ops')).contextFor(admin) as never;
});
afterAll(async () => {
	(await import('../api/forge')).setForge(null);
	await stop();
});

test('the pass stores every open PR it read, promotions too, and drops closed ones', async () => {
	const { openPr, setForge } = await import('../api/forge');
	const { refreshOpen } = await import('../api/ops/github-events');
	await sql(`INSERT INTO pr_facts (pr_number, facts) VALUES (999, '{}')`);
	setForge({
		check: async () => {},
		pulls: async () => ({}),
		openPulls: async () => [openPr(pull)]
	});
	expect(await refreshOpen(ctx)).toEqual({ open: 1, refreshed: 1 });
	const rows = await sql('SELECT pr_number, head_sha FROM pr_facts ORDER BY pr_number');
	expect(rows).toEqual([{ pr_number: 42, head_sha: 'a'.repeat(40) }]);
});

test("wait-pr's door: live answers one PR's snapshot, and 404 once it holds none", async () => {
	const res = await app.request('/pr/42');
	expect(res.status).toBe(200);
	const body = await res.json();
	expect(body.head_sha).toBe('a'.repeat(40));
	expect(body.facts.checks.map((c: { state: string }) => c.state)).toContain('running');
	expect((await app.request('/pr/43')).status).toBe(404);
	expect((await app.request('/pr/x')).status).toBe(400);
});
