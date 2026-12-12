import { expect, test } from 'bun:test';
import { promote, type Promotion } from '../api/forge-promote';
import type { gh } from '../api/forge-http';
const sha = 'a'.repeat(40),
	base = 'b'.repeat(40),
	repo = 'owner/repo';
function simulation(to: Promotion['to'], fail = '') {
	const branch = 'promote/' + to + '-' + sha;
	const writes: string[] = [];
	let merged = false,
		ref = false,
		opened = false;
	const pr = {
		number: 77,
		head: { ref: branch, sha: fail === 'wrong head' ? base : sha, repo: { full_name: repo } },
		base: { ref: to, sha: base }
	};
	const write = (what: string) => {
		writes.push(what);
		if (fail === what) throw Error('lost reply');
	};
	const read = async (path: string, _token: string, init?: RequestInit) => {
		const route = path.slice(('/repos/' + repo).length);
		if (route === '/commits/' + to) return { sha: base, commit: { tree: { sha: base } } };
		if (route === '/commits/main') return { sha: fail === 'stale' ? base : sha };
		if (route === '/compare/' + base + '...' + sha)
			return {
				status: merged ? 'behind' : 'diverged',
				merge_base_commit: { commit: { tree: { sha: fail === 'conflict' ? sha : base } } }
			};
		if (route === '/compare/' + sha + '...next')
			return { status: fail === 'unrelated' ? 'diverged' : 'identical' };
		if (route.startsWith('/actions/workflows/'))
			return {
				workflow_runs:
					fail === 'missing'
						? []
						: [
								{
									head_sha: sha,
									head_branch: 'main',
									event: 'push',
									status: 'completed',
									conclusion: route.includes('/' + fail + '.yml') ? 'failure' : 'success'
								}
							]
			};
		if (route.startsWith('/git/matching-refs/'))
			return ref || fail === 'moved'
				? [{ ref: 'refs/heads/' + branch, object: { sha: fail === 'moved' ? base : sha } }]
				: [];
		if (route.startsWith('/pulls?')) return opened ? [pr] : [];
		expect(init?.method).toBe('POST');
		const body = JSON.parse(String(init?.body));
		if (route === '/git/refs') {
			expect(body).toEqual({ sha, ref: 'refs/heads/' + branch });
			ref = true;
			write('ref');
			return {};
		}
		if (route === '/pulls') {
			expect(body).toMatchObject({ base: to, head: branch });
			opened = true;
			write('pr');
			return pr;
		}
		throw Error(route);
	};
	const run = () =>
		promote(repo, '', { do: 'promote', to, sha }, read as typeof gh, async (_r, _t, n, how) => {
			expect(n).toBe(77);
			expect(how).toEqual({ method: 'merge', sha });
			if (fail === 'blocked' && writes.length === 2) {
				writes.push('blocked');
				throw Error('required checks pending');
			}
			merged = true;
			write('merge');
		});
	return { writes, run };
}
for (const to of ['live', 'next'] as const) {
	for (const step of ['ref', 'pr', 'merge', 'blocked'])
		test(to + ' retries after ' + step + ' without duplicating remote writes', async () => {
			const { run, writes } = simulation(to, step);
			await expect(run()).rejects.toThrow(
				step === 'blocked' ? 'required checks pending' : 'lost reply'
			);
			await run();
			await run();
			expect(writes.filter((w) => w !== 'blocked')).toEqual(['ref', 'pr', 'merge']);
		});
	for (const failure of [
		'wrong head',
		'moved',
		'conflict',
		...(to === 'next' ? ['ci', 'gates', 'missing'] : ['unrelated'])
	])
		test(to + ' rejects ' + failure, async () => {
			const { run, writes } = simulation(to, failure);
			await expect(run()).rejects.toThrow();
			expect(writes).not.toContain('merge');
			if (failure !== 'wrong head') expect(writes).toEqual([]);
		});
}
test('an old green main cannot advance next', async () => {
	const { run, writes } = simulation('next', 'stale');
	await run();
	expect(writes).toEqual([]);
});
