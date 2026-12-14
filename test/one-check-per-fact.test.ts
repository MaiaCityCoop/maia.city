// I-481: one check per fact. A measure in gates/arch is a metric gate of its own, judged on the
// whole repository. A test gate (gates/*.test.ts) that runs the same measure on the same repository
// and expects its count, or a slice of it, to be 0 measures that fact a second time: the metric
// already fails for every file the slice names. Such a case goes; the metric stays. A test that
// runs a measure on a planted tree (its own cwd, as gates/measures-lib.test.ts does) proves the
// measure and is not counted.
import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/** Runs of a measure on the repository itself: by path from the root, or through measure(). */
const RERUN = [
	/spawnSync\(\s*process\.execPath,\s*\[\s*['"`]gates\/arch\/([\w-]+)\.ts['"`]\s*\]/g,
	/\bmeasure\(\s*['"`]([\w-]+)['"`]\s*\)/g
];

/** Every place a test gate re-runs a measure, as `file: measure`. */
function reruns(files: { path: string; text: string }[]) {
	return files.flatMap(({ path, text }) =>
		RERUN.flatMap((re) => [...text.matchAll(re)].map((m) => `${path}: ${m[1]}`))
	);
}

test('no test gate re-runs a measure that is its own metric gate', () => {
	const files = execFileSync('git', ['ls-files', 'gates'], { encoding: 'utf8' })
		.split('\n')
		.filter((f) => /^gates\/[^/]+\.test\.ts$/.test(f))
		.map((path) => ({ path, text: readFileSync(path, 'utf8') }));
	expect(files.length).toBeGreaterThan(100);
	expect(reruns(files)).toEqual([]);
});

test('both ways of re-running a measure are found, a planted tree is not', () => {
	const found = reruns([
		{
			path: 'gates/a.test.ts',
			text: "spawnSync(process.execPath, ['gates/arch/frontend-copies.ts'], { encoding: 'utf8' })"
		},
		{ path: 'gates/b.test.ts', text: "const result = measure('test-setup-copies');" },
		{
			path: 'gates/c.test.ts',
			text: "Bun.spawnSync(['bun', join(ROOT, 'gates/arch/test-setup-copies.ts')], { cwd: dir })"
		}
	]);
	expect(found).toEqual(['gates/a.test.ts: frontend-copies', 'gates/b.test.ts: test-setup-copies']);
});
