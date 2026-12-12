// Only the live adapter can merge.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const tracked = () =>
	Bun.spawnSync(['git', 'ls-files']).stdout.toString().split('\n').filter(Boolean);

/** A merge of a PR: GitHub's merge endpoint, or gh's `pr merge`. */
const MERGES = /\/pulls\/[^/`'"\s]+\/merge\b|'pr',\s*'merge'|gh\s+pr\s+merge/;

test('one file merges PRs on live', () => {
	const code = tracked().filter((f) => /^(api|scripts|src)\//.test(f) && /\.(ts|svelte)$/.test(f));
	const merging = code.filter((f) => MERGES.test(readFileSync(f, 'utf8')));
	expect(merging).toEqual(['api/forge-http.ts']);
});

test('no workflow writes a revert with a token of its own', () => {
	const workflows = tracked().filter((f) => f.startsWith('.github/workflows/'));
	for (const f of workflows) {
		expect(/revert-pr\.ts|GUILTY_/.test(readFileSync(f, 'utf8')), f).toBe(false);
	}
	const runner = readFileSync('.github/workflows/gate-runner.yml', 'utf8');
	expect(/create-github-app-token/.test(runner), 'gate-runner.yml mints a token').toBe(false);
});
