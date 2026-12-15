import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '../..');

/** A measure's value: its whole output one non-negative number and its exit 0, else NaN. */
function metricValue(code: number | null, stdout: string) {
	const text = stdout.trim();
	const value = Number(text);
	return code === 0 &&
		value >= 0 &&
		value <= Number.MAX_SAFE_INTEGER &&
		/^\d+(?:\.\d+)?$/.test(text) &&
		String(value) === text
		? value
		: Number.NaN;
}

type Run = { count: number; log: string };
export const measure = (name: string, cwd = ROOT): Run => {
	const r = Bun.spawnSync(['bun', join(ROOT, 'gates/arch', `${name}.ts`)], { cwd });
	return { count: scannerCount(r, name), log: r.stderr.toString() };
};
export const scannerCount = (
	r: { stdout: Uint8Array; stderr: Uint8Array; exitCode: number | null },
	name = 'scanner'
) => {
	const value = metricValue(r.exitCode, Buffer.from(r.stdout).toString());
	if (!Number.isSafeInteger(value))
		throw new Error(name + ' did not return a count: ' + r.stderr.toString());
	return value;
};
export const on = (
	files: Record<string, string>,
	name: string,
	setup?: (dir: string) => void
): Run => {
	const dir = mkdtempSync(join(tmpdir(), 'maia-measure-'));
	try {
		for (const [path, text] of Object.entries(files)) {
			mkdirSync(dirname(join(dir, path)), { recursive: true });
			writeFileSync(join(dir, path), text);
		}
		setup?.(dir);
		return measure(name, dir);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
};

// Intentionally invalid scanner inputs, never executed by the test process.
export const setupViolations = {
	'test/a.test.ts': 'await startLocal();',
	'test/helpers/local.ts': 'await startLocal();',
	'gates/arch/walks.ts': "readdirSync('api');",
	'gates/arch/lib.ts': "readdirSync('.');",
	'test/golden/surface/ops.json': '{}',
	'test/b.test.ts': "const ci = { event: 'push' };",
	'test/definition.test.ts':
		"const g = { runner:'test', strength:'tested', spec:{path:'g.ts'}, rule:'== 1' };",
	'test/forge.test.ts': `const fake: Forge = {
 pulls, history, compare, raw, openPulls, runTimes, rulesets, attestations,
 async openPr(){return 1}, 'dispatch': async ()=>'1'
 };`,
	'test/retired.test.ts': 'const old = { check: async () => {} };',
	'test/shared.test.ts': "const ok = recordingForge({openPr, dispatch}); const g = gateDef('g.ts');"
};
