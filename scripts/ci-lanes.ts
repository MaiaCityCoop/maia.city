// CI's independent checks run side by side, on a few runners (PARTS): `ci-lanes.ts <part>` runs one
// runner's share, without a part all of it. Each lane is a
// list of package scripts run in order; lanes run in parallel and every lane must pass. Output is
// printed per lane when it ends, so logs do not interleave. Nothing is skipped: the same checks
// as before, only not one after another.
import { CITY_PAUSED } from './ci-plan';
import { inParallel } from './pool';

/** The app build's public settings for CI; only the build sees them, not the tests. */
export const BUILD_ENV = {
	PUBLIC_ENV_NAME: 'ci',
	PUBLIC_API_URL: 'http://localhost:8787',
	PUBLIC_AUTH_URL: 'http://localhost:8788',
	PUBLIC_REALTIME_URL: 'http://localhost',
	PUBLIC_SIGNIN: 'passkey',
	PUBLIC_LIVE_APP_URL: 'http://localhost:5174/'
};
const ENV: Record<string, Record<string, string>> = { build: BUILD_ENV };

/** The tests, dealt out over this many runners, each on all of its cores. gates/timings.json only
 * deals the files out evenly: a file it does not know runs all the same. */
const SHARDS = 4;
const shard = (n: number) =>
	`test --parallel=4 --timings=gates/timings.json --shard=${n}/${SHARDS}`;

/** The runners of CI's job `lanes` (its matrix in ci.yml) and the lanes of each. */
export const PARTS: Record<string, string[][]> = {
	code: [
		['lint'],
		// svelte-kit sync writes .svelte-kit: typecheck and the app build share one lane.
		['typecheck', 'build'],
		['check:neon'],
		// Neon Functions run Node 24: bundle the API like Neon does and load it there.
		['test:bundle'],
		// The 3D city's types; its gates have runners of their own (job `city` in ci.yml).
		...(CITY_PAUSED ? [] : [['munich:types']])
	],
	// The repo's metric checks (scripts/checks.ts), each against its rule.
	checks: [['checks']],
	// The 3D engine's kernel (Rust): its tests and build, or nothing when the cache has this one.
	engine: [['engine']],
	...Object.fromEntries(
		Array.from({ length: SHARDS }, (_, i) => [`tests-${i + 1}`, [[shard(i + 1)]]])
	)
};
export const LANES: string[][] = Object.values(PARTS).flat();

// Only the bundle smoke test invokes Node. Check its runtime on PATH, not Bun's.
export function runtimeNote(script: string, node?: string): string | null {
	if (script !== 'test:bundle') return null;
	const version = node ?? (Bun.spawnSync(['node', '--version']).stdout.toString().trim() || 'none');
	return /^v?24(?:\.|$)/.test(version)
		? null
		: `${script} ran on Node ${version}; CI runs it on Node 24`;
}

const run = (s: string) => ['bun', 'run', ...s.split(' ')];

/** One lane: its scripts in order, each with its own env (the build gets BUILD_ENV). */
export async function lane(scripts: string[], cmd: (s: string) => string[] = run) {
	const started = performance.now();
	let log = '';
	for (const s of scripts) {
		const p = Bun.spawn(cmd(s), {
			stdout: 'pipe',
			stderr: 'pipe',
			env: { ...process.env, ...ENV[s] }
		});
		const [out, err] = await Promise.all([
			new Response(p.stdout).text(),
			new Response(p.stderr).text()
		]);
		const code = await p.exited;
		log += `$ bun run ${s}\n${out}${err}`;
		if (code !== 0) return { scripts, ok: false, log, s: (performance.now() - started) / 1000 };
	}
	return { scripts, ok: true, log, s: (performance.now() - started) / 1000 };
}

if (import.meta.main) {
	const part = process.argv[2];
	const lanes = part === undefined ? LANES : PARTS[part];
	if (!lanes) throw new Error(`ci-lanes.ts [${Object.keys(PARTS).join(' | ')}], not ${part}`);
	const results = await inParallel(lanes, lanes.length, (l) => lane(l));
	for (const r of results) {
		console.log(
			`::group::${r.ok ? 'ok  ' : 'FAIL'} ${r.scripts.join(' -> ')} (${r.s.toFixed(0)} s)`
		);
		console.log(r.log);
		console.log('::endgroup::');
	}
	const failed = results.filter((r) => !r.ok);
	for (const r of failed) console.log(`::error::${r.scripts.join(' -> ')} failed`);
	for (const note of lanes.flat().map((s) => runtimeNote(s)))
		if (note) console.log(`::warning::${note}`);
	process.exit(failed.length ? 1 : 0);
}
