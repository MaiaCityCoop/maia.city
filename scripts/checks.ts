// The repository's metric checks: each script prints a number last, and its rule here says what
// that number may be. One line per check; the run fails when any number breaks its rule or a
// script prints none.
//
//   bun scripts/checks.ts            every check
//   bun scripts/checks.ts nesting    only the checks whose path contains one of the words
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';

type Op = '==' | '<=' | '>=';
type Check = { path: string; op: Op; limit: number };

const check = (path: string, op: Op, limit: number): Check => ({ path, op, limit });
const zero = (name: string) => check(`gates/arch/${name}.ts`, '==', 0);

export const CHECKS: Check[] = [
	check('gates/no-inputs.ts', '==', 0),
	check('gates/brain/recall-hit-rate.ts', '>=', 0.933),
	check('gates/arch/env-seam.ts', '<=', 25),
	check('gates/arch/db-outside-ops.ts', '<=', 7),
	check('gates/arch/runtime-deps.ts', '<=', 24),
	check('gates/arch/source-only-gates.ts', '<=', 10),
	check('gates/arch/job-timeout-max.ts', '<=', 30),
	check('gates/arch/first-load.ts', '<=', 152000),
	check('gates/arch/access-outside-caps.ts', '<=', 0),
	check('gates/arch/unpaged-lists.ts', '<=', 0),
	...[
		'bun-only-api',
		'emojis',
		'typescript-only',
		'bun-not-npm',
		'sleeps',
		'nesting',
		'duplication',
		'no-runtime-installs',
		'type-errors-scripts',
		'size-limits',
		'sql-interpolation',
		'secrets-in-code',
		'unsafe-html',
		'dynamic-code',
		'sensitive-logs',
		'unchecked-input',
		'env-outside-config',
		'sdk-outside-seams',
		'secrets-outside-gateway',
		'egress-outside-gateway',
		'silent-catch',
		'floating-promises',
		'thrown-non-errors',
		'unstructured-logs',
		'select-star',
		'queries-in-loops',
		'listener-cleanup',
		'z-index-literals',
		'writes-outside-tx',
		'unbounded-concurrency',
		'sync-fs-in-api',
		'llm-outside-gateway',
		'unversioned-prompts',
		'model-names',
		'inline-icons',
		'style-literals',
		'data-states',
		'unlabeled-controls',
		'route-logic',
		'ui-reaches-db',
		'boundaries',
		'import-cycles',
		'shipped-code',
		'suppressions',
		'module-names',
		'deprecated-apis',
		'untested-ops',
		'chrome-outside-shell',
		'neon-contract-gaps',
		'unproved-measures',
		'dead-code',
		'test-setup-copies',
		'frontend-copies',
		'api-context-copies',
		'legacy-paths'
	].map(zero)
];

/** The last number a script printed on stdout, or null. */
export function lastNumber(stdout: string): number | null {
	const found = stdout.match(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi);
	return found ? Number(found.at(-1)) : null;
}

export const holds = (value: number, op: Op, limit: number) =>
	op === '==' ? value === limit : op === '<=' ? value <= limit : value >= limit;

type Result = Check & { value: number | null; ok: boolean; ms: number; err: string };

async function measure(root: string, c: Check): Promise<Result> {
	const start = performance.now();
	const p = Bun.spawn([process.execPath, '--no-env-file', c.path], {
		cwd: root,
		stdout: 'pipe',
		stderr: 'pipe'
	});
	const [out, err, code] = await Promise.all([
		new Response(p.stdout).text(),
		new Response(p.stderr).text(),
		p.exited
	]);
	const value = code === 0 ? lastNumber(out) : null;
	const ok = value !== null && holds(value, c.op, c.limit);
	return { ...c, value, ok, ms: Math.round(performance.now() - start), err };
}

/** Runs the checks, a few at a time, and answers them in the order given. */
export async function runChecks(root: string, checks = CHECKS, parallel = availableParallelism()) {
	const results: Result[] = new Array(checks.length);
	let next = 0;
	const worker = async () => {
		while (next < checks.length) {
			const i = next++;
			results[i] = await measure(root, checks[i]!);
		}
	};
	await Promise.all(Array.from({ length: Math.max(1, Math.min(parallel, checks.length)) }, worker));
	return results;
}

if (import.meta.main) {
	const root = resolve(import.meta.dir, '..');
	const words = process.argv.slice(2);
	const chosen = words.length
		? CHECKS.filter((c) => words.some((w) => c.path.includes(w)))
		: CHECKS;
	const results = await runChecks(root, chosen);
	for (const r of results) {
		const shown = r.value === null ? 'no number' : String(r.value);
		console.log(
			`${r.ok ? 'ok  ' : 'FAIL'} ${r.path}: ${shown} (rule ${r.op} ${r.limit}, ${r.ms} ms)`
		);
		if (!r.ok && r.err.trim()) console.log(r.err.trim().split('\n').slice(-15).join('\n'));
	}
	const failed = results.filter((r) => !r.ok).length;
	console.log(`${results.length - failed} of ${results.length} checks hold`);
	if (failed) process.exit(1);
}
