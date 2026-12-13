import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { openOrUpdatePr } from '../api/forge-pr';

const writers = [
	/\/pulls\/[^/`'"\s]+\/merge\b|\b(?:mergePullRequest|enablePullRequestAutoMerge|enqueuePullRequest|updateRef|createRef|deleteRef)\b/,
	/\bgh\s+pr\s+merge\b|['"]pr['"],\s*['"]merge['"]|\bgit\s+push\b|['"]git['"],\s*['"]push['"]/,
	/\/(?:merges|git\/refs)\b|\/branches\/[^/`'"\s]+\/rename\b/,
	/revert-pr\.ts|GUILTY_|peter-evans\/enable-pull-request-automerge/
];

function writes(path: string, source: string) {
	// Only the rule recording PR writes files. Its destination is tested below.
	if (path === 'api/forge-pr.ts')
		source = source.replaceAll('/git/refs/${ref}`', '').replaceAll('/git/refs`', '');
	return writers.some((pattern) => pattern.test(source));
}

test('no product module or workflow merges PRs or advances protected branches', () => {
	const scan = Bun.spawnSync(['git', 'ls-files', '-z']);
	expect(scan.exitCode).toBe(0);
	const paths = scan.stdout
		.toString()
		.split('\0')
		.filter(
			(path) =>
				/^(api|delivery|scripts|src|\.github)\//.test(path) &&
				/\.(?:[cm]?[jt]sx?|svelte|ya?ml|sh)$/.test(path)
		);
	expect(paths).toContain('api/forge-pr.ts');
	expect(paths).toContain('.github/workflows/verify-snapshot.yml');
	expect(paths.filter((path) => writes(path, readFileSync(path, 'utf8')))).toEqual([]);
	for (const planted of [
		'gh pr merge 7',
		"['pr','merge']",
		'/repos/owner/repo/pulls/7/merge',
		'enablePullRequestAutoMerge(input: {})',
		'mergePullRequest',
		'updateRef',
		'/repos/org/repo/git/refs/heads/main',
		'git push origin HEAD:live',
		'/repos/org/repo/merges'
	]) {
		expect(writes('api/planted.ts', planted), planted).toBe(true);
	}
	const runner = readFileSync('.github/workflows/verify-snapshot.yml', 'utf8');
	expect(runner).not.toContain('create-github-app-token');
});

test('the recording writer refuses protected, disguised and arbitrary branches before making a call', async () => {
	let calls = 0;
	for (const branch of [
		'main',
		'next',
		'live',
		'refs/heads/main',
		'feature',
		'avenMAIA/rule-scores/../main',
		'avenMAIA/rule-scores%2F..%2Flive'
	]) {
		await expect(
			openOrUpdatePr(
				async () => {
					calls++;
				},
				'owner/repo',
				{ branch, title: 'T', body: '', draft: false, files: [{ path: 'recording', content: 'x' }] }
			)
		).rejects.toThrow('invalid recording branch');
	}
	expect(calls).toBe(0);
});
