// I-469: everything a session checks before it pushes, side by side: bun run check:fast. The same
// lint, typecheck and tests as `lint`, `typecheck` and `test`, only not one after another. Live
// still measures every snapshot by itself; nothing here stands in for that.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname } from 'node:path';

const TIMES = 'node_modules/.cache/check-fast.json';
const TEST_FILE = '**/*{.test,_test,.spec,_spec}.{ts,tsx,js,jsx,mjs,cjs}';
type Times = Record<string, number>;

/** Every test file on exactly one process, the slowest first on the least loaded. */
export function deal(
	files: string[],
	times: Times,
	count: number,
	together: (f: string) => boolean
) {
	const lanes = Array.from({ length: count }, () => ({ load: 0, files: [] as string[] }));
	// A file never measured costs about what most do.
	const cost = (f: string) => times[f] ?? 0.4;
	const place = (some: string[], lane = lanes.reduce((a, b) => (b.load < a.load ? b : a))) => {
		lane.files.push(...some);
		lane.load += some.reduce((sum, f) => sum + cost(f), 0);
	};
	const bound = files.filter(together);
	if (bound.length) place(bound);
	for (const f of files.filter((f) => !together(f)).sort((a, b) => cost(b) - cost(a))) place([f]);
	return lanes.filter((l) => l.files.length).map((l) => l.files);
}

/** What one test process said: how long each file took, and whether it ran all it was given. */
export function readRun(said: string, files: string[], code: number) {
	const times: Times = {};
	let file = '';
	for (const line of said.split('\n')) {
		const named = /^(\S+):$/.exec(line)?.[1];
		if (named && files.includes(named)) times[(file = named)] = 0.1;
		const ms = /^\((?:pass|fail)\) .*\[([\d.]+)ms\]$/.exec(line)?.[1];
		if (ms && file) times[file] += Number(ms) / 1000;
	}
	const [, tests = '0', ran = '0'] = /^Ran (\d+) tests? across (\d+) files?/m.exec(said) ?? [];
	return { ok: code === 0 && Number(ran) === files.length, tests: Number(tests), times };
}

/** Only the failed tests, each with what it said; the end of the output if none is named. */
export function failures(said: string) {
	const found: string[] = [];
	let block: string[] = [];
	for (const line of said.split('\n')) {
		const result = /^\((pass|fail|skip|todo)\) /.exec(line)?.[1];
		if (result === 'fail' && block.some((l) => l.trim())) found.push([...block, line].join('\n'));
		if (result || /^\S+\.\w+:$/.test(line) || /^\d+ tests? failed:$/.test(line)) block = [];
		else block.push(line);
	}
	return found.join('\n') || said.slice(-4_000);
}

/**
 * An Intel git on an Apple chip is translated on every start: one file that starts it often took
 * 52 s with it and 7 s without (2026-12-14). Apple's own is native, so it goes first on the path.
 */
function nativePath() {
	const path = process.env.PATH ?? '';
	if (process.platform !== 'darwin' || process.arch !== 'arm64') return path;
	const ask = (cmd: string, args: string[]) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();
	try {
		if (ask('/usr/bin/file', ['-bL', ask('/usr/bin/which', ['git'])]).includes('arm64'))
			return path;
		console.log(
			'git is an Intel build; using the one of the Xcode tools. To fix it: brew install git'
		);
		return dirname(ask('/usr/bin/xcrun', ['-f', 'git'])) + ':' + path;
	} catch {
		return path;
	}
}

async function run(args: string[], PATH: string) {
	const p = Bun.spawn([process.execPath, ...args], {
		stdout: 'pipe',
		stderr: 'pipe',
		env: { ...process.env, PATH }
	});
	const [out, err, code] = await Promise.all([
		new Response(p.stdout).text(),
		new Response(p.stderr).text(),
		p.exited
	]);
	return { said: out + err, code };
}

async function main() {
	const started = performance.now();
	const since = () => ((performance.now() - started) / 1000).toFixed(0) + ' s';
	const PATH = nativePath();
	let red = false;
	const tell = (what: string, ok: boolean, said: string) => {
		red ||= !ok;
		console.log(`${since()} ${ok ? 'ok ' : 'RED'} ${what}`);
		if (!ok) console.log(said);
	};
	const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'));
	// The first part writes what the other parts and some tests read.
	const [sync, ...types] = (scripts.typecheck as string).split(' && ');
	const step = async (command: string) => {
		const { said, code } = await run(['x', '--no-install', ...command.split(' ')], PATH);
		tell(command, code === 0, said.slice(-8_000));
	};
	await step(sync!);
	const files = ['test', 'gates']
		.flatMap((root) => [...new Bun.Glob(TEST_FILE).scanSync(root)].map((f) => `${root}/${f}`))
		.sort();
	const times: Times = existsSync(TIMES) ? JSON.parse(readFileSync(TIMES, 'utf8')) : {};
	// These write the same bundle, so they take turns.
	const bundles = (f: string) => readFileSync(f, 'utf8').includes('build-fn');
	const lanes = deal(files, times, Math.max(2, availableParallelism() - 2), bundles);
	const options = (scripts.test as string).split(' ').slice(1, -2);
	let tests = 0;
	const suite = async (mine: string[], n: number) => {
		const { said, code } = await run([...options, ...mine.map((f) => './' + f)], PATH);
		const r = readRun(said, mine, code);
		tests += r.tests;
		Object.assign(times, r.times);
		tell(`tests ${n + 1}/${lanes.length}`, r.ok, failures(said));
	};
	await Promise.all([step(scripts.lint), ...types.map(step), ...lanes.map(suite)]);
	mkdirSync(dirname(TIMES), { recursive: true });
	writeFileSync(TIMES, JSON.stringify(times));
	console.log(`${since()} ${red ? 'RED' : 'all green'}: ${tests} tests in ${files.length} files`);
	process.exitCode = red ? 1 : 0;
}
if (import.meta.main) await main();
