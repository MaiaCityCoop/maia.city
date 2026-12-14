// I-481: one check per fact. A measure in gates/arch is a metric gate of its own, judged on the
// whole repository. A test gate (gates/**/*.test.ts) that runs the same measure on the same
// repository and expects its count, or a slice of it, to be 0 measures that fact a second time: the
// metric already fails for every file the slice names. Such a case goes; the metric stays.
// A test gate that names a measure (its path, or measure('name')) counts here, however it starts
// it, unless it plants a tree of its own to run it in (mkdtemp, or a cwd: it passes): that proves
// the measure and is not counted.
import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const tracked = (dir: string) =>
	execFileSync('git', ['ls-files', dir], { encoding: 'utf8' }).split('\n').filter(Boolean);

/** Planting a tree: a temporary directory, or a working directory handed to the run. */
const PLANTS = /\bmkdtemp(?:Sync)?\(|\bcwd\s*:/;
/** The code of a file: comment lines say what other checks measure and run nothing. */
const code = (text: string) =>
	text
		.split('\n')
		.filter((l) => !/^\s*(?:\/\/|\/?\*)/.test(l))
		.join('\n');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every test gate that names a measure without planting a tree, as `file: measure`. */
function reruns(measures: string[], files: { path: string; text: string }[]) {
	return files.flatMap(({ path, text: source }) => {
		const text = code(source);
		return PLANTS.test(text)
			? []
			: measures
					.filter((m) =>
						new RegExp(
							`gates/arch/${esc(m)}(?:\\.ts)?\\b|\\bmeasure\\(\\s*['"\`]${esc(m)}['"\`]`
						).test(text)
					)
					.map((m) => `${path}: ${m}`);
	});
}

test('no test gate re-runs a measure that is its own metric gate', () => {
	const measures = tracked('gates/arch')
		.filter((f) => /^gates\/arch\/[^/]+\.ts$/.test(f) && !f.endsWith('.test.ts'))
		.map((f) => f.slice('gates/arch/'.length, -3));
	const files = tracked('gates')
		.filter((f) => f.endsWith('.test.ts'))
		.map((path) => ({ path, text: readFileSync(path, 'utf8') }));
	expect(measures.length).toBeGreaterThan(40);
	expect(files.length).toBeGreaterThan(100);
	expect(reruns(measures, files)).toEqual([]);
});

test('every way of starting a measure on the repository is found; a planted tree is not', () => {
	// Made-up measure names, so this file proves no real measure (gates/arch/unproved-measures.ts).
	const m = ['planted-one', 'planted-two'];
	const at = (name: string) => ['gates', 'arch', `${name}.ts`].join('/');
	const files = [
		`spawnSync(process.execPath, ['${at(m[0])}'], { encoding: 'utf8' })`,
		`execFileSync('bun', ['${at(m[0])}'])`,
		`Bun.spawnSync(['bun', join(ROOT, '${at(m[0])}')])`,
		`const path = '${at(m[0])}'; spawnSync('bun', [path]);`,
		`const result = measure('${m[1]}');`,
		`const result = measure('${m[1]}', ROOT);`,
		`Bun.spawnSync(['bun', join(ROOT, '${at(m[1])}')], { cwd: dir })`,
		`const dir = mkdtempSync(join(tmpdir(), 'x-')); measure('${m[1]}', dir);`,
		`// G-353 counts ${at(m[0])}, and measure('${m[1]}') says so.`
	].map((text, i) => ({ path: `gates/t${i}.test.ts`, text }));
	expect(reruns(m, files)).toEqual([
		'gates/t0.test.ts: planted-one',
		'gates/t1.test.ts: planted-one',
		'gates/t2.test.ts: planted-one',
		'gates/t3.test.ts: planted-one',
		'gates/t4.test.ts: planted-two',
		'gates/t5.test.ts: planted-two'
	]);
});
