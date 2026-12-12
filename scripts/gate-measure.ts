// How one gate is measured (I-268): the one copy, shared by CI's gate runner and the local
// `bun run gates:changed`. A run gets a clean environment, the gate's 60 s limit and a test
// gate its own bunfig and JUnit report (I-92); a metric prints its number as its last line; a
// proof gate (I-209) builds its Lean package, 1 with no sorry.
// I-239: with `trace`, the run goes under strace and the answer says what it read (its manifest).
// I-306: on CI every run goes through the sandbox (scripts/gate-sandbox.ts), as its lane's user.
import { mkdirSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, normalize, resolve } from 'node:path';
import { readTrace, tracedCommand } from './gate-inputs';
import {
	GATE_TIMEOUT_MS,
	readReport,
	readSuites,
	SHARED_TIMEOUT_MS,
	sharedCommand,
	testCommand,
	testFiles,
	testValue
} from './gate-results';
import { laneIds, laneRun, own, runnerIds, sandboxCommand, sandboxOn } from './gate-sandbox';
import { proofCommand, proofValue } from './lean';

const MAX_LOG = 1024 * 1024;

export type Measurable = {
	runner: 'test' | 'metric' | 'proof';
	spec: { path: string; name?: string };
};

/**
 * Runs a command in the workspace with nothing from CI in its environment; traced into `trace`.
 * In the sandbox it runs as `lane`'s user in its own view of the workspace, `give` (paths outside it
 * the run must write) is that user's for the run only, and nothing it started outlives it.
 */
export async function run(
	ws: string,
	cmd: string[],
	trace?: string,
	lane = 0,
	give: string[] = [],
	limit = GATE_TIMEOUT_MS
) {
	const started = performance.now();
	const traced = (c: string[]) => (trace ? tracedCommand(c, trace) : c);
	const ids = sandboxOn() ? laneIds(lane) : null;
	const box = ids ? laneRun(ids, ws) : null;
	if (ids) own(give, ids);
	const p = Bun.spawn(
		ids && box
			? sandboxCommand(cmd, { lane: ids, env: box.env, view: box.view, wrap: traced })
			: traced(cmd),
		{
			cwd: ws,
			timeout: limit,
			stdout: 'pipe',
			stderr: 'pipe',
			env: ids
				? { PATH: process.env.PATH ?? '' }
				: {
						PATH: process.env.PATH ?? '',
						HOME: process.env.HOME ?? '/tmp',
						TMPDIR: realpathSync(tmpdir()),
						TZ: 'UTC',
						MAIA_SEED: '1',
						CI: 'true'
					}
		}
	);
	const [stdout, stderr] = await Promise.all([
		new Response(p.stdout).text(),
		new Response(p.stderr).text()
	]);
	const code = await p.exited;
	if (box) {
		box.done();
		own(give, runnerIds());
	}
	return {
		code,
		signal: p.signalCode,
		out: stdout,
		log: `${stdout}\n${stderr}`.slice(-MAX_LOG),
		ms: Math.round(performance.now() - started)
	};
}

let traces = 0;

/** What a traced run read, or undefined when it cannot be known exactly. */
function recorded(ws: string, g: Measurable, trace: string | undefined) {
	if (!trace) return undefined;
	const files = readTrace(trace, resolve(ws), normalize(g.spec.path));
	return files ? { files } : undefined;
}

/**
 * One gate's value in the workspace: a test gate 1 or 0, a metric its number (NaN when it printed
 * none). I-239: with `record`, also the manifest of what the run read.
 */
export async function measure(ws: string, g: Measurable, record = false, lane = 0) {
	const trace = record ? join(tmpdir(), `maia-trace-${process.pid}-${++traces}`, 't') : undefined;
	if (trace) mkdirSync(dirname(trace), { recursive: true });
	if (g.runner === 'test') {
		const files = testFiles();
		const r = await run(ws, testCommand(g.spec, files), trace, lane, [dirname(files.report)]);
		const value = testValue(r.code, readReport(files), g.spec);
		return { value, ms: r.ms, log: r.log, inputs: recorded(ws, g, trace) };
	}
	// I-209: a proof gate builds the Lean package at spec.path (I-349: or the module a .lean file
	// is, its theorems hash-locked); 1 only with no sorry.
	if (g.runner === 'proof') {
		const cmd = proofCommand(ws, g.spec.path);
		if (!cmd)
			return { value: 0, ms: 0, log: `${g.spec.path}: in no Lean package`, inputs: undefined };
		const r = await run(ws, cmd, trace, lane);
		return {
			value: proofValue(r.code, r.log),
			ms: r.ms,
			log: r.log,
			inputs: recorded(ws, g, trace)
		};
	}
	const r = await run(ws, ['bun', g.spec.path], trace, lane);
	const last = r.out.trim().split('\n').at(-1)?.trim() ?? '';
	const value = r.code === 0 && /^-?\d+(\.\d+)?$/.test(last) ? Number(last) : Number.NaN;
	return { value, ms: r.ms, log: r.log, inputs: recorded(ws, g, trace) };
}

/**
 * Many test gates in one process: its exit code and the JUnit report every file's value is read
 * from (readSuites). Same clean environment and sandbox lane as one gate's run; not traced, so a
 * gate that passes here reports no manifest.
 */
async function measureShared(ws: string, paths: string[], lane = 0) {
	const files = testFiles();
	const r = await run(
		ws,
		sharedCommand(paths, files),
		undefined,
		lane,
		[dirname(files.report)],
		SHARED_TIMEOUT_MS
	);
	return { code: r.code, report: readReport(files), ms: r.ms, log: r.log };
}

// A bounded batch limits the work repeated after one bad file. Named tests,
// metrics and proofs retain their own process and input trace.
export function batches<G extends Measurable>(gates: G[], lanes: number) {
	const shared: G[] = [];
	const jobs: G[][] = [];
	for (const gate of gates) {
		if (gate.runner === 'test' && !gate.spec.name) shared.push(gate);
		else jobs.push([gate]);
	}
	const width = Math.min(16, Math.ceil(shared.length / lanes));
	for (let n = 0; n < shared.length; n += width) jobs.push(shared.slice(n, n + width));
	return jobs;
}

type Reading = Awaited<ReturnType<typeof measure>>;
// Every batch occupies one sandbox lane. A failed process contributes no
// evidence. Re-run only its members, and report missing values as absent.
export async function measureBatch<G extends Measurable>(
	ws: string,
	group: G[],
	lane: number,
	record = false
) {
	const results = new Map<G, Reading>();
	const r =
		group.length > 1
			? await measureShared(
					ws,
					group.map((g) => g.spec.path),
					lane
				).catch((error: unknown) => {
					console.warn('Retrying batch individually', String(error));
					return null;
				})
			: null;
	if (r?.code === 0) {
		const suites = readSuites(r.report);
		for (const gate of group) {
			const suite = suites.get(gate.spec.path.replace(/^\.\//, ''));
			if (suite?.value === 1)
				results.set(gate, {
					...suite,
					log: `passed with ${group.length - 1} other test gates`,
					inputs: undefined
				});
		}
	}
	for (const gate of group) {
		if (results.has(gate)) continue;
		try {
			const m = await measure(ws, gate, record, lane);
			if (Number.isFinite(m.value)) results.set(gate, m);
		} catch (e) {
			console.warn('Gate unavailable', gate.spec.path, String(e));
		}
	}
	return results;
}
