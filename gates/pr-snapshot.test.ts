// I-319: webhook and periodic refresh share the same PR facts.
import { recordingForge } from '../test/helpers/fixtures';
import { expect, test } from 'bun:test';
import { useLocal } from '../test/helpers/local';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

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
	baseRefName: 'main',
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

test('webhook and scheduled refresh derive identical checks for the same head', async () => {
	const { openPr, toFacts } = await import('../api/forge');
	const pr = openPr(pull);
	expect(pr).toEqual({ number: 42, sha: pull.headRefOid, facts: toFacts(pull) });
	expect(pr.facts.checks.filter((c) => c.state === 'passed').map((c) => c.name)).toEqual([
		'ci',
		'e2e',
		'lint',
		'maia ci'
	]);
	expect(pr.facts.base).toBe('main');
});

test('one file reads PR check rollups, and no script re-reads the pass', () => {
	expect(code.filter((f) => /statusCheckRollup|check-runs?/.test(read(f)))).toEqual([
		'api/forge.ts'
	]);
	expect(existsSync('scripts/reconcile.ts')).toBe(false);
	expect(existsSync('scripts/gh.ts')).toBe(false);
	expect(read('scripts/wait-pr.ts')).toMatch(/\/pr\//);
});

const local = useLocal('pr-snapshot', {
	forge: recordingForge({
		openPulls: async () => [(await import('../api/forge')).openPr(pull)]
	}).forge
});

test('refresh stores open heads, drops closed PRs and serves their facts to wait-pr', async () => {
	const { refreshOpen } = await import('../api/ops/github-events');
	const { app } = await import('../api/index');
	const { sql, ctx } = local;
	await sql(`INSERT INTO pr_facts (pr_number, facts) VALUES (999, '{}')`);
	expect(await refreshOpen(ctx)).toEqual({ open: 1, refreshed: 1 });
	const rows = await sql('SELECT pr_number, head_sha FROM pr_facts ORDER BY pr_number');
	expect(rows).toEqual([{ pr_number: 42, head_sha: 'a'.repeat(40) }]);
	const res = await app.request('/pr/42');
	expect(res.status).toBe(200);
	const body = await res.json();
	expect(body.head_sha).toBe('a'.repeat(40));
	expect(body.facts.checks.map((c: { state: string }) => c.state)).toContain('running');
	expect((await app.request('/pr/43')).status).toBe(404);
	expect((await app.request('/pr/x')).status).toBe(400);
});
