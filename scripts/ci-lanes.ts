// I-66: CI's independent checks run side by side in the one required job 'ci'. Each lane is a
// list of package scripts run in order; lanes run in parallel and every lane must pass. Output is
// printed per lane when it ends, so logs do not interleave. Nothing is skipped: the same checks
// as before, only not one after another.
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

export const LANES: string[][] = [
	['lint'],
	// svelte-kit sync writes .svelte-kit: typecheck and the app build share one lane.
	['typecheck', 'build'],
	['check:neon'],
	['test'],
	// Neon Functions run Node 24: bundle the API like Neon does and load it there.
	['build:api', 'test:bundle']
];

// I-270: CI runs the lanes on Node 24 (ci.yml's setup-node); a lane that needs it and runs on
// another Node (a cloud worker's sandbox has 22) is named, so a local green says what it covered.
const NODE: Record<string, number> = { 'test:bundle': 24 };

/** The `node` on PATH, which the bundle lane runs; Bun's own process.version is not it. */
const nodeOnPath = () => Bun.spawnSync(['node', '--version']).stdout.toString().trim() || 'none';

export function runtimeNote(script: string, node = nodeOnPath()): string | null {
	const want = NODE[script];
	if (!want || Number(node.replace(/^v/, '').split('.')[0]) === want) return null;
	return `${script} ran on Node ${node}; CI runs it on Node ${want}`;
}

const run = (s: string) => ['bun', 'run', s];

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

// The snapshot verifier runs every Bun test in its isolated measurement job.
export function lanesFor(candidate?: string, head?: string) {
	if (!candidate) return LANES;
	if (!/^[0-9a-f]{40}$/.test(candidate) || head !== candidate) throw Error('Wrong snapshot tree');
	return LANES.filter((lane) => lane.length !== 1 || lane[0] !== 'test');
}

if (import.meta.main) {
	const candidate = process.env.MAIA_SNAPSHOT_CANDIDATE;
	const lanes = lanesFor(
		candidate,
		candidate ? (await Bun.$`git rev-parse HEAD`).text().trim() : undefined
	);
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
