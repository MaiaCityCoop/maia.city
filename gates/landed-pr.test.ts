// I-141: a gate version proposed on an intent activates when its PR merges, whatever the merge
// method. 2026-12-08: #325 landed as a merge commit ("Merge pull request #325 from ..."), the
// runner read only squash titles ending "(#N)", so gate.apply never ran and main stayed red.
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dir, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

test('the landed PR comes from GitHub first, whatever the merge method', async () => {
	const { landedPr } = await import('../scripts/landed-pr');
	const sha = 'c1aed13';
	const asked: string[] = [];
	const lookup = (s: string) => {
		asked.push(s);
		return [
			{ number: 320, base: 'main', merge_commit_sha: 'other' },
			{ number: 325, base: 'main', merge_commit_sha: sha }
		];
	};
	expect(landedPr({ sha, subject: 'a subject that names nothing', lookup })).toBe(325);
	expect(asked).toEqual([sha]);
	// A PR into another branch that holds the commit is not the one that landed it on main.
	expect(
		landedPr({
			sha,
			subject: 'nothing',
			lookup: () => [{ number: 9, base: 'next', merge_commit_sha: sha }]
		})
	).toBeNull();
});

test('without GitHub the subject is the fallback: squash and merge commits both name the PR', async () => {
	const { landedPr, prOfSubject } = await import('../scripts/landed-pr');
	const down = () => {
		throw new Error('GitHub unreachable');
	};
	expect(prOfSubject('Stories rename (I-139) (#325)')).toBe(325);
	expect(prOfSubject('Merge pull request #325 from MaiaCityCoop/aven/i-139-stories')).toBe(325);
	expect(prOfSubject('Merge main into Stories (I-139)')).toBeNull();
	expect(prOfSubject('Fix #12 in passing')).toBeNull();
	expect(
		landedPr({
			sha: 'c1aed13',
			subject: 'Merge pull request #325 from MaiaCityCoop/aven/i-139-stories',
			lookup: down
		})
	).toBe(325);
	expect(landedPr({ sha: 'x', subject: 'Membership (I-135) (#327)', lookup: () => [] })).toBe(327);
});

test('the main runner and bisect resolve the PR through landed-pr, never their own title parse', () => {
	const runner = read('scripts/gate-runner.ts');
	expect(runner).toContain("from './landed-pr'");
	expect(runner).not.toMatch(/\\\(#\(\\d\+\)\\\)/);
	const bisect = read('scripts/bisect.ts');
	expect(bisect).toContain("from './landed-pr'");
	expect(bisect).not.toMatch(/\\\(#\(\\d\+\)\\\)/);
	// The main job may ask GitHub which PR a commit belongs to.
	const wf = read('.github/workflows/gate-runner.yml');
	const gates = wf.slice(wf.indexOf('\n  gates:'), wf.indexOf('\n  revert:'));
	expect(gates).toMatch(/pull-requests: read/);
	expect(gates).toMatch(/GH_TOKEN: \$\{\{ github\.token \}\}/);
});

test('every merge an agent makes into main is a squash; only promotions keep merge commits', () => {
	const files = [
		...readdirSync(join(ROOT, 'scripts'))
			.filter((f) => f.endsWith('.ts'))
			.map((f) => `scripts/${f}`),
		...readdirSync(join(ROOT, '.github/workflows')).map((f) => `.github/workflows/${f}`)
	];
	for (const f of files) {
		for (const line of read(f).split('\n')) {
			if (!/gh pr merge|'gh', 'pr', 'merge'/.test(line)) continue;

			expect(`${f}: ${line.trim()}`).toMatch(/--squash|'--squash'/);
		}
	}
	// The op that opens intent PRs says how they land (I-299).
	expect(read('api/ops/intent-pr.ts')).toMatch(/squash/i);
});

test('every caller of the runner grants each permission its jobs ask for', () => {
	// 2026-12-08: the main job asked for pull-requests, gates.yml did not grant it, and every
	// Gates run on main ended in startup_failure.
	type Wf = {
		permissions?: Record<string, string>;
		jobs: Record<string, { uses?: string; permissions?: Record<string, string> }>;
	};
	const parse = (f: string) => Bun.YAML.parse(read(f)) as Wf;
	const rank = (v: string | undefined) => ['none', 'read', 'write'].indexOf(v ?? 'none');
	const asked = new Map<string, string>();
	for (const job of Object.values(parse('.github/workflows/gate-runner.yml').jobs))
		for (const [k, v] of Object.entries(job.permissions ?? {}))
			if (rank(v) > rank(asked.get(k))) asked.set(k, v);
	const callers = readdirSync(join(ROOT, '.github/workflows'))
		.map((f) => `.github/workflows/${f}`)
		.filter((f) => f !== '.github/workflows/gate-runner.yml');
	let found = 0;
	for (const f of callers) {
		const wf = parse(f);
		for (const job of Object.values(wf.jobs ?? {})) {
			if (!job.uses?.includes('gate-runner.yml')) continue;
			found++;
			const granted = job.permissions ?? wf.permissions ?? {};
			for (const [k, v] of asked)
				expect(`${f} ${k}: ${granted[k] ?? 'none'}`).toBe(
					`${f} ${k}: ${rank(granted[k]) >= rank(v) ? granted[k] : v}`
				);
		}
	}
	expect(found).toBeGreaterThan(0);
});
