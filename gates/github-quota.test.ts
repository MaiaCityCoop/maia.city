// I-105: agents share one login's GitHub requests, so waiting for a PR is slow and shared.
// I-319: the wait asks live's PR snapshot, not GitHub: it spends none of those requests.
import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('one wait helper: 30 s apart, shared per PR', async () => {
	const { waitPr } = await import('../scripts/wait-pr');
	const dir = mkdtempSync(join(tmpdir(), 'maia-wait-'));
	let calls = 0;
	const slept: number[] = [];
	const answers = (['ready', 'checking', 'verified'] as const).map((revision) => ({
		head_sha: 'a'.repeat(40),
		revision,
		facts: { conflict: false, review: false, queued: false, checks: [], base: 'main' }
	}));
	let time = 0;
	const deps = {
		dir,
		now: () => time,
		read: () => answers[calls++]!,
		sleep: async (ms: number) => void (time += slept[slept.push(ms) - 1]!)
	};
	expect((await waitPr(7, deps)).state).toBe('verified');
	expect(slept[0]).toBeGreaterThanOrEqual(30_000);
	expect(slept[1]).toBeGreaterThanOrEqual(30_000);
	// A second wait within 30 s takes the shared answer: no new look.
	await waitPr(7, deps);
	expect(calls).toBe(3);
});

test('the wait reads live, never GitHub', () => {
	const src = readFileSync('scripts/wait-pr.ts', 'utf8');
	expect(src).toMatch(/\/pr\//);
	expect(src).not.toMatch(/graphql|statusCheckRollup|check-runs/);
});

test('no script, workflow or mod watches GitHub faster than every 30 s', () => {
	const files = [
		...new Bun.Glob('{scripts,mods,.github}/**/*.{ts,tsx,sh,yml,json}').scanSync({ dot: true })
	];
	const watch = /gh\W+(run\W+watch|pr\W+checks\b[^\n]*--watch)[^\n]*/g;
	const fast = [...files, 'package.json'].flatMap((f) =>
		[...readFileSync(f, 'utf8').matchAll(watch)]
			.filter((m) => !(Number(/(--interval|-i)\W+(\d+)/.exec(m[0])?.[2]) >= 30))
			.map((m) => `${f}: ${m[0]}`)
	);
	expect(fast).toEqual([]);
});
