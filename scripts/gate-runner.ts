// The gate runner (I-7): asks live which gates to run for this CI run, writes each gate's
// hash-locked source over the workspace copy, runs it with a clean environment and a 60 s
// limit, and reports one number per gate. Live's judge decides; this job only fails if it
// says so. Run from main's checkout: bun runner/scripts/gate-runner.ts <workspace>
//
// On a PR it runs in three jobs (I-53), so PR code never shares a job with the token:
//   --plan <dir>                 with the token, main's checkout only: the plan and its sources
//   --measure <ws> <dir> <out>   without the token: measures the PR, writes <out>/results.json
//   --report <out>               with the token, main's checkout only: reports, then gate.finish
import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join, normalize } from 'node:path';
import { judgeValue } from '../api/gates';
import { findGuilty } from './bisect';
import { acceptResults, suiteValue, type Result } from './gate-results';
import { measure as measureIn, measureShared } from './gate-measure';
import {
	enterSandbox as enter,
	install,
	laneIds,
	laneRun,
	sandboxCommand,
	sandboxOn,
	sandboxPath,
	syncWorkspace
} from './gate-sandbox';
import { forProofs, toolchain } from './lean';
import { callLive, LIVE } from './live-call';
import { inParallel } from './pool';
import { retry } from '../api/retry';
import { REPOSITORY } from '../api/urls';
import { invariantCount, smoke } from './smoke';
import { trainRange } from './train';
import { OpCallError, tolerant } from './state-sync';
import { branchReport, holds, revertedShas } from './branch-intents';
import { committed, divergent } from './gate-sources';
import { githubLookup, landedPr } from './landed-pr';
import { commitStatuses, deployedAt, neonSwitch } from './neon-switch';

const MODE = /^--(plan|measure|report)$/.exec(process.argv[2] ?? '')?.[1] ?? null;
const ARGS = MODE ? process.argv.slice(3) : process.argv.slice(2);
const WS = MODE === 'measure' ? ARGS[0] : MODE ? '.' : (ARGS[0] ?? '.');
/** I-66: gates run side by side, one per core; each still has its own 60 s limit. */
const PARALLEL = Math.max(2, availableParallelism());

type Gate = {
	gate_id: string;
	name: string;
	title: string;
	def_hash: string;
	runner: 'test' | 'metric' | 'proof';
	spec: { path: string; name?: string };
	rule: string;
	source_hash: string;
};
type Verdict = { gate: string; value: number; limit: number; pass: boolean; tightened: boolean };

/**
 * I-239: a run that measures records what each gate read. I-322: the PR's measuring job too: it
 * runs the commit in the sandbox under main's runner (I-306), and strace runs outside it, so the
 * code under test cannot shape what is recorded. The judge keeps a push run's manifest as the
 * closure and only the hash of a PR's. Needs the image's strace (nothing is installed at run time,
 * I-79); without it nothing is recorded.
 */
const RECORDS = (MODE === null || MODE === 'measure') && !!Bun.which('strace');
if ((MODE === null || MODE === 'measure') && !RECORDS)
	console.log('::warning::no strace on this runner: gate inputs are not recorded (I-239)');
const measure = (g: Gate, record = false, lane = 0) => measureIn(WS, g, record, lane);

/**
 * I-306: before the commit under test runs at all, the sandbox is set up and proven to hold, and
 * the workspace's generated files are made inside it. `results` is where this job writes.
 * I-380: it fails closed: without the sandbox it asked for, the job measures nothing and exits 1.
 */
function enterSandbox(results: string) {
	try {
		if (enter(WS, results))
			console.log(
				'Measuring in the sandbox: a user per lane, no network, a private view of the checkout'
			);
	} catch (e) {
		console.log(`::error::${e instanceof Error ? e.message : e}`);
		process.exit(1);
	}
	syncWorkspace(WS);
}

/** I-306: an older commit of the workspace, installed without its scripts (blame probes). */
function checkoutAt(sha: string) {
	Bun.spawnSync(['git', 'checkout', '-qf', sha], { cwd: WS });
	if (!existsSync(join(WS, 'package.json'))) return;
	install(WS);
	syncWorkspace(WS);
}

// The measuring job has no token, and must not need one. I-246: the others hold none either: each
// call to live asks live-call.ts for one, fetched again before it expires.
const HAS_TOKEN = MODE !== 'measure';
const REF = process.env.GITHUB_REF ?? '';
const SHA = process.env.GITHUB_SHA ?? '';
/** Where each environment's API answers /health with the commit it serves (I-9). */
const ENV_API: Record<string, string> = {
	next:
		process.env.MAIA_NEXT_API ??
		'https://br-wild-fog-bhxug8xx-api.compute.c-10.eu-central-1.aws.neon.tech',
	live: LIVE
};

/**
 * The commit an environment's /health names, or undefined. I-160: one probe never waits more
 * than 3 s; a request held by a draining old version is dropped and the next probe goes out.
 */
const servedCommit = (env: string) =>
	fetch(`${ENV_API[env]}/health`, { signal: AbortSignal.timeout(3_000) })
		.then((r) => r.json() as Promise<{ commit?: string | null }>)
		.then((h) => h.commit ?? undefined)
		// an unreachable /health leaves the commit unknown, and the caller says so
		.catch(() => undefined);

/** Waits until the environment's /health reports this commit: a finished deploy is not yet serving it. */
async function waitServed(branch: 'next' | 'live') {
	await retry(
		async () => {
			const served = await servedCommit(branch);
			if (served !== SHA)
				throw new Error(
					`${branch} never served ${SHA.slice(0, 7)} (serves ${served ?? 'unknown'})`
				);
		},
		// I-95: next serves a new commit within seconds; look every 2 s, not with a 30 s backoff.
		{ attempts: Number.POSITIVE_INFINITY, baseMs: 2_000, maxMs: 2_000, deadlineMs: 15 * 60_000 }
	);
	// I-242: the first moment the environment served this commit ends Neon's switch.
	servedAt ??= Date.now() / 1000;
}
let servedAt: number | undefined;

/**
 * On next and live: once the environment serves this commit, advance the intents whose
 * merge commits the push carries. Waiting first also means live already serves any state
 * op this push brings.
 */
/** Advances what the push carries; returns the carried merge commits (I-56: next proposes them). */
async function advanceBranch(branch: 'next' | 'live'): Promise<string[]> {
	await waitServed(branch);
	const c = await tolerant('state.candidates', () =>
		callLive<{ candidates: { intent: string; merge_sha: string }[] }>('state.candidates', {})
	);
	if (!c) return [];
	const contained = c.candidates.filter(
		(x) =>
			Bun.spawnSync(['git', 'merge-base', '--is-ancestor', x.merge_sha, 'HEAD'], { cwd: WS })
				.exitCode === 0
	);
	console.log(
		`${branch} serves ${SHA.slice(0, 7)}, carrying: ${contained.map((x) => x.intent).join(', ') || 'no new intents'}`
	);
	if (!contained.length) return [];
	const shas = contained.map((x) => x.merge_sha);
	const r = await tolerant('state.advance', () =>
		callLive<{ moved: string[] }>('state.advance', { shas })
	);
	if (r) console.log(`moved ${r.moved.join(', ') || 'nothing'}`);
	return shas;
}

/**
 * I-83: after a green push, every intent's state is set to what the branches hold: main's head,
 * and the commits next and live serve. Skipped when either environment does not say.
 */
async function syncStates() {
	const [next, live] = await Promise.all([servedCommit('next'), servedCommit('live')]);
	if (!next || !live) return console.log('::warning::next or live names no commit: no state sync');
	Bun.spawnSync(['git', 'fetch', '-q', 'origin'], { cwd: WS });
	// I-106: a branch merged but not yet served would be reported as if the work were gone.
	if (!holds(WS, next, 'origin/next') || !holds(WS, live, 'origin/live'))
		return console.log('::warning::next or live is still deploying: no state sync');
	try {
		const report = branchReport(WS, { main: 'origin/main', next, live });
		const r = await tolerant('state.sync', () =>
			callLive<{ moved: string[] }>('state.sync', report)
		);
		if (r) console.log(`git says: moved ${r.moved.join(', ') || 'nothing'}`);
	} catch (e) {
		// Bookkeeping, not a gate: the next green push tries again.
		console.log(`::warning::state sync failed: ${e instanceof Error ? e.message : String(e)}`);
	}
}

type Plan = { commit: string; ref: string; intent: string | null; gates: Gate[] };
const fetchPlan = async () => {
	const p = await callLive<Plan>('gate.plan', {});
	console.log(
		`Gates for ${p.ref} @ ${p.commit.slice(0, 7)}${p.intent ? ` (${p.intent})` : ''}: ${p.gates.length}`
	);
	return p;
};

/** Each gate's hash-locked source, fetched once. */
const sources = new Map<string, Uint8Array>();

/** I-96: every planned source in one call; an older live without it is asked one by one. */
async function fetchSources(gates: Gate[]) {
	const hashes = [...new Set(gates.map((g) => g.source_hash))].filter((h) => !sources.has(h));
	for (let i = 0; i < hashes.length; i += 100) {
		const r = await tolerant('gate.sources', () =>
			callLive<{ sources: Record<string, string> }>('gate.sources', {
				hashes: hashes.slice(i, i + 100)
			})
		);
		for (const [hash, base64] of Object.entries(r?.sources ?? {})) {
			const bytes = new Uint8Array(Buffer.from(base64, 'base64'));
			if (bytesToHex(blake3(bytes)) === hash) sources.set(hash, bytes);
		}
	}
}

/** Writes the gate's locked source over the workspace copy; the commit's own copy is never used. */
async function placeSource(g: Gate) {
	let bytes = sources.get(g.source_hash);
	if (!bytes) {
		const src = await callLive<{ base64: string }>('gate.source', { hash: g.source_hash });
		bytes = new Uint8Array(Buffer.from(src.base64, 'base64'));
		if (bytesToHex(blake3(bytes)) !== g.source_hash) throw new Error('source_mismatch');
		sources.set(g.source_hash, bytes);
	}
	const path = normalize(join(WS, g.spec.path));
	if (!path.startsWith(normalize(WS))) throw new Error('bad_path');
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, bytes);
}

/** One gate measured (its source already placed): a failed assertion is 0. No measurement is never a number. */
async function measured(g: Gate, lane: number): Promise<Result> {
	const m = await measure(g, RECORDS, lane);
	if (!Number.isFinite(m.value)) throw new Error('no finite result');
	return {
		gate_id: g.gate_id,
		def_hash: g.def_hash,
		value: m.value,
		ms: m.ms,
		log: m.log,
		sandboxed: sandboxOn(),
		...(m.inputs ? { inputs: m.inputs } : {})
	};
}

/**
 * Test gates without a name filter run together, one process per lane instead of one per gate
 * (282 gate files: 69 s in one process, 570 s one by one, 2026-12-10). A gate passes there only
 * when its process ended cleanly and its own file's suite is complete and clean. Every other gate
 * is measured alone as before: a suite that failed or is missing, a whole lane whose process did
 * not exit 0, a metric, a proof, a named test. So a red verdict and its log are always one gate's
 * own run.
 */
async function passedTogether(gates: Gate[]): Promise<Map<string, Result>> {
	const together = gates.filter((g) => g.runner === 'test' && !g.spec.name);
	const passed = new Map<string, Result>();
	if (together.length < 2) return passed;
	const lanes = Math.min(PARALLEL, together.length);
	const groups = Array.from({ length: lanes }, (_, n) =>
		together.filter((_, i) => i % lanes === n)
	);
	await inParallel(groups, lanes, async (group, lane) => {
		const paths = group.map((g) => g.spec.path);
		const run = await measureShared(WS, paths, lane).catch((e: unknown) => {
			console.log(`::warning::${paths.length} test gates not measured together: ${why(e)}`);
			return null;
		});
		if (run?.code !== 0) return;
		for (const g of group) {
			const suite = suiteValue(run.report, g.spec.path);
			if (suite.value === 1)
				passed.set(g.gate_id, {
					gate_id: g.gate_id,
					def_hash: g.def_hash,
					value: 1,
					ms: suite.ms,
					log: `passed in one process with ${group.length - 1} other test gates`,
					sandboxed: sandboxOn()
				});
		}
	});
	return passed;
}

/**
 * I-66: every planned gate measured side by side. All locked sources are placed first, so no gate
 * runs while another's workspace copy is still in place.
 */
async function measureAll(gates: Gate[]): Promise<Result[]> {
	const placed = new Set<string>();
	// The measuring job holds no token: its sources came from the plan job.
	if (HAS_TOKEN) await fetchSources(gates).catch(() => {});
	for (const g of gates)
		await placeSource(g).then(
			() => placed.add(g.gate_id),
			() => {}
		);
	// I-209: the pinned Lean toolchain, fetched before any gate runs, only when a proof is planned.
	// I-306: in the sandbox, from a cache outside the runner's home, read-only to the lane users.
	if (sandboxOn()) process.env.LEAN_CACHE ??= join(tmpdir(), 'maia-lean');
	await forProofs(gates);
	if (sandboxOn() && gates.some((g) => g.runner === 'proof')) sandboxPath(await toolchain());
	// Whatever goes wrong with the shared runs, every gate is still measured alone, as before.
	const together = await passedTogether(gates.filter((g) => placed.has(g.gate_id))).catch(
		(e: unknown) => {
			console.log(`::warning::test gates not measured together: ${why(e)}`);
			return new Map<string, Result>();
		}
	);
	// I-406: both PR shards and push runs leave absent evidence to reportAll.
	// A synthetic zero could satisfy an upper bound and permanently tighten its ratchet.
	const rows = await inParallel(gates, PARALLEL, async (g, lane) => {
		const shared = together.get(g.gate_id);
		if (shared) return shared;
		if (!placed.has(g.gate_id)) {
			console.log(`::warning::${g.name} source could not be placed`);
			return;
		}
		try {
			return await measured(g, lane);
		} catch (error) {
			console.log(`::warning::${g.name} was not measured: ${why(error)}`);
		}
	});
	return rows.filter((r): r is Result => r !== undefined);
}

type Reuse = {
	reused: boolean;
	from: string[];
	missing: string[];
	verdicts: (Verdict & { gate_id: string })[];
};
/**
 * I-66: asks the judge whether this tree was already judged; it decides from its own verdicts.
 * I-239: and whether a push run judged a gate on the same inputs (it hashes them from git).
 */
async function reuse(): Promise<Reuse | null> {
	const r = await tolerant('gate.reuse', () => callLive<Reuse>('gate.reuse', {}));
	if (r?.reused)
		console.log(
			`Already judged: ${r.from.map((s) => s.slice(0, 7)).join(', ') || 'this commit'} passed every gate with the same inputs; nothing to measure.`
		);
	else if (r)
		console.log(`Measuring: ${r.missing.length} gates have no passing verdict for these inputs.`);
	return r;
}

const results: { gate: Gate; verdict?: Verdict; error?: string }[] = [];

/**
 * I-95: the gates the judge still asks to measure. The others it reused (or this commit already
 * passed), so they go into the results as the judge's verdicts and are not measured again.
 */
function afterReuse(gates: Gate[], r: Reuse | null): Gate[] {
	if (!r) return gates;
	const missing = new Set(r.missing);
	const byId = new Map(r.verdicts.map((v) => [v.gate_id, v]));
	for (const g of gates.filter((g) => !missing.has(g.name)))
		results.push({
			gate: g,
			verdict: byId.get(g.gate_id) ?? {
				gate: g.name,
				value: 1,
				limit: 1,
				pass: true,
				tightened: false
			}
		});
	return gates.filter((g) => missing.has(g.name));
}

type Reported = { gate_id: string; verdict?: Verdict; error?: string };
const why = (e: unknown) => (e instanceof Error ? e.message : String(e));
const wire = ({ gate_id, def_hash, value, ms, log, inputs, sandboxed }: Result) => ({
	gate_id,
	def_hash,
	value,
	ms,
	log: log.slice(-100_000),
	// I-380: whether main's runner ran it in the sandbox; the judge is told with every report.
	sandboxed,
	...(inputs ? { inputs } : {})
});

/** One gate at a time, for a live that does not serve gate.reports yet. */
async function reportOne(gate: Gate, r: Result) {
	await callLive<Verdict>('gate.report', wire(r)).then(
		(verdict) => results.push({ gate, verdict }),
		(e) => results.push({ gate, error: why(e) })
	);
}

async function reportBatch(batch: { gate: Gate; report: Result }[]) {
	let answer: { results: Reported[] } | null;
	try {
		answer = await tolerant('gate.reports', () =>
			callLive<{ results: Reported[] }>('gate.reports', {
				reports: batch.map((b) => wire(b.report))
			})
		);
	} catch (e) {
		for (const { gate } of batch) results.push({ gate, error: why(e) });
		return;
	}
	if (!answer) {
		for (const b of batch) await reportOne(b.gate, b.report);
		return;
	}
	const byId = new Map(answer.results.map((r) => [r.gate_id, r]));
	for (const { gate } of batch) {
		const r = byId.get(gate.gate_id);
		results.push({
			gate,
			verdict: r?.verdict,
			error: r?.verdict ? undefined : (r?.error ?? 'not judged')
		});
	}
}
async function reportAll(gates: Gate[], get: (g: Gate) => Promise<Result | undefined>) {
	const measured: { gate: Gate; report: Result }[] = [];
	for (const g of gates) {
		const r = await get(g).catch((e: unknown) => {
			console.log(`::warning::${g.name} was not measured: ${e instanceof Error ? e.message : e}`);
			return undefined;
		});
		if (!r) results.push({ gate: g, error: 'not measured' });
		else measured.push({ gate: g, report: r });
	}
	// I-96: twenty to a call; logs are cut to their end, where a failure says why.
	for (let i = 0; i < measured.length; i += 20) await reportBatch(measured.slice(i, i + 20));
	for (const { gate, verdict, error } of results)
		console.log(
			error
				? `ERROR ${gate.name} ${gate.title}: ${error}`
				: `${verdict!.pass ? 'PASS ' : 'FAIL '} ${gate.name} ${gate.title}: ${verdict!.value} (${gate.rule.split(' ')[0]} ${verdict!.limit})${verdict!.tightened ? ' baseline tightened' : ''}`
		);
}

/** I-379: the planned gates whose locked source is not main's file; they fail main's run. */
const diverged: string[] = [];
async function reportDivergence(gates: Gate[]) {
	diverged.push(...divergent(gates, committed(WS, 'HEAD')));
	if (diverged.length)
		console.log(`::error::gate versions that are not main's file: ${diverged.join(', ')}`);
	await tolerant('gate.divergence', () => callLive('gate.divergence', { gates: diverged }));
}

/** Asks live for the plan, measures every gate and reports it, in this one job (pushes). */
async function measureGates() {
	const plan = await fetchPlan();
	if (REF === 'refs/heads/main') await reportDivergence(plan.gates);
	const todo = afterReuse(plan.gates, await reuse());
	if (todo.length) enterSandbox('gate-results');
	const all = new Map((await measureAll(todo)).map((m) => [m.gate_id, m]));
	await reportAll(todo, async (g) => all.get(g.gate_id));
	return results;
}

/** I-53: the judge posts the required check 'maia judge' for this run. */
async function finishRun() {
	const head = process.env.PR_HEAD_SHA;
	const r = await callLive<{
		conclusion: string;
		missing: string[];
		failing: string[];
		posted: boolean;
	}>('gate.finish', head ? { head_sha: head } : {}).catch((e: Error) => {
		console.log(`::warning::gate.finish failed: ${e.message}`);
		return null;
	});
	if (r) console.log(`Judge check: ${r.conclusion}${r.posted ? '' : ' (not posted here)'}`);
}

/** I-56: every gate green on next; the carried intents move to proposal for a person to sign. */
async function propose(carried: string[]) {
	if (!carried.length) return;
	const r = await tolerant('state.propose', () =>
		callLive<{ moved: string[] }>('state.propose', { shas: carried })
	);
	if (r) console.log(`proposed ${r.moved.join(', ') || 'nothing'}`);
}

// I-59: in GitHub's merge queue the board shows the PR as queued while it is tested on top of main.
const QUEUED = process.env.GITHUB_EVENT_NAME === 'merge_group';

/** Tells live where the queued PR stands; an older live without the op only warns. */
async function queue(status: 'queued' | 'dropped', gates: string[]) {
	await tolerant('state.queue', () => callLive('state.queue', { status, gates }));
}

/**
 * I-67: the push job reports how long its stage took, from its first step (STAGE_STARTED, set by
 * the workflow) or, without it, from this process's start. Duration gates judge it.
 */
type StageReport = { stage: string; seconds?: number; switch?: number; verdicts: Verdict[] };
const STAGE_STARTED =
	Number(process.env.STAGE_STARTED) || Math.floor((Date.now() - performance.now()) / 1000);
async function exitStage(code: number): Promise<never> {
	// Only a push has a stage, and its time never turns the run red: a failed report only warns.
	if (!/^refs\/heads\/(main|next|live)$/.test(REF)) process.exit(code);
	const seconds = Math.max(1, Math.round(Date.now() / 1000 - STAGE_STARTED));
	// I-242: on next, the part of the stage Neon kept the old version answering is not ours.
	const neonWait =
		REF === 'refs/heads/next' && servedAt !== undefined
			? neonSwitch({
					deployed: deployedAt(commitStatuses(process.env.GITHUB_REPOSITORY ?? REPOSITORY, SHA)),
					served: servedAt,
					stageStarted: STAGE_STARTED
				})
			: undefined;
	const r = await tolerant('stage.report', () =>
		callLive<StageReport>('stage.report', { seconds, switch: neonWait })
	).catch((e: Error) => {
		console.log(`::warning::stage.report failed: ${e.message}`);
		return null;
	});
	if (r)
		console.log(
			`${r.stage} stage took ${seconds} s${r.switch ? ` (Neon's switch ${r.switch} s, ours ${r.seconds} s)` : ''}${r.verdicts.map((v) => `; ${v.gate} ${v.pass ? 'PASS' : 'FAIL'} median ${v.value} (<= ${v.limit})`).join('')}`
		);
	process.exit(code);
}

const pushed = /^refs\/heads\/(next|live)$/.exec(REF)?.[1] as 'next' | 'live' | undefined;
if (pushed === 'next') {
	// I-68: the judge posts 'maia ci' on this commit when CI passed its tree on main; the live
	// promotion PR's head is this commit, so live does not run CI again.
	const ci = await tolerant('ci.carry', () => callLive<{ pass: boolean }>('ci.carry', {})).catch(
		(e: Error) => (console.log(`::warning::ci.carry failed: ${e.message}`), null)
	);
	if (ci) console.log(`maia ci on next: ${ci.pass ? 'carried' : 'no CI pass for this tree'}`);
	// I-153: measuring needs only the tree, so it runs while next deploys and settles. Its error,
	// if any, surfaces where it is awaited; nothing is proposed before every gate is green.
	const measuring = measureGates();
	// not dropped: the error surfaces where measuring is awaited
	measuring.catch(() => {});
	// I-24: next must pass its smoke check before its train moves on. Neon keeps the old version
	// answering for up to a minute after a deploy: look again every 2 s, not with a growing backoff.
	await waitServed('next');
	const failed = await smoke(ENV_API.next, SHA, {
		attempts: 30,
		waitMs: 2_000,
		maxWaitMs: 2_000,
		log: console.log
	});
	if (!failed.length) {
		console.log(`next passes its smoke check at ${SHA.slice(0, 7)}`);
		// I-222: the invariants next broke while serving, the smoke run's requests included. I-229:
		// live serves runtime.report and the runtime gate is active, so the count must be readable
		// and reported; either failing fails the stage.
		const invariants = await invariantCount(ENV_API.next);
		const runtime = await callLive<{ verdicts: Verdict[] }>('runtime.report', { invariants });
		const runtimeRed = runtime.verdicts.filter((v) => !v.pass).map((v) => v.gate);
		console.log(
			`next broke ${invariants} runtime invariants${runtimeRed.length ? `: ${runtimeRed.join(', ')} FAIL` : ''}`
		);
		const carried = await advanceBranch('next');
		// I-56: next measures every gate; all green, the carried intents wait for a signature.
		const measuredOnNext = await measuring;
		if (runtimeRed.length || !measuredOnNext.every((r) => r.verdict?.pass)) {
			console.log(`::error::gates red on next at ${SHA.slice(0, 7)}: nothing is proposed`);
			await exitStage(1);
		}
		await propose(carried);
		await syncStates();
		await exitStage(0);
	}
	console.log(`::error::next is red at ${SHA.slice(0, 7)}: ${failed.join(', ')}`);
	// Only a blamed intent is held back; without one the whole train waits.
	if (await blameTrain(failed)) await advanceBranch('next');
	await measuring.catch((e: unknown) =>
		console.log(`::warning::measuring failed too: ${e instanceof Error ? e.message : e}`)
	);
	await exitStage(1);
}
if (pushed) {
	await advanceBranch(pushed);
	await syncStates();
	await exitStage(0);
}

if (MODE === 'plan') {
	const dir = ARGS[0] ?? 'gate-plan';
	const plan = await fetchPlan();
	// I-66, I-95: the measuring job measures only what the judge did not reuse.
	const r = await reuse();
	if (r) plan.gates = plan.gates.filter((g) => r.missing.includes(g.name));
	mkdirSync(join(dir, 'sources'), { recursive: true });
	await fetchSources(plan.gates);
	for (const g of plan.gates) {
		let bytes: Uint8Array | undefined = sources.get(g.source_hash);
		if (!bytes) {
			const src = await callLive<{ base64: string }>('gate.source', { hash: g.source_hash });
			bytes = Buffer.from(src.base64, 'base64');
		}
		writeFileSync(join(dir, 'sources', g.source_hash), bytes);
	}
	writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan));
	if (QUEUED) await queue('queued', []);
	process.exit(0);
}
if (MODE === 'measure') {
	const [, dir = 'gate-plan', out = 'gate-results'] = ARGS;
	const plan = JSON.parse(readFileSync(join(dir, 'plan.json'), 'utf8')) as Plan;
	for (const g of plan.gates)
		sources.set(g.source_hash, new Uint8Array(readFileSync(join(dir, 'sources', g.source_hash))));
	// I-96: the matrix splits the plan; each job measures every n-th gate.
	const [shard, shards] = (process.env.SHARD ?? '1/1').split('/').map(Number) as [number, number];
	enterSandbox(out);
	const measuredAll = await measureAll(plan.gates.filter((_, i) => i % shards === shard - 1));
	mkdirSync(out, { recursive: true });
	writeFileSync(join(out, `results-${shard}.json`), JSON.stringify(measuredAll));
	process.exit(0);
}
if (MODE === 'report') {
	// The plan comes fresh from the judge; the measuring job's file only supplies numbers.
	const plan = await fetchPlan();
	// I-66, I-95: the judge, not the plan job's file, says which gates it already judged.
	const todo = afterReuse(plan.gates, await reuse());
	const dir = ARGS[0] ?? 'gate-results';
	const raw = todo.length
		? readdirSync(dir)
				.filter((f) => f.endsWith('.json'))
				.flatMap((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Result[])
		: [];
	const kept = new Map(acceptResults(todo, raw).map((r) => [r.gate_id, r]));
	await reportAll(todo, async (g) => kept.get(g.gate_id));
	const red = results.filter((r) => !r.verdict?.pass).map((r) => r.gate.name);
	if (QUEUED && red.length) await queue('dropped', red);
	await finishRun();
	process.exit(results.every((r) => r.verdict?.pass) ? 0 : 1);
}

// On main: GitHub says which PR landed this commit, whatever the merge method (I-141).
const subject = Bun.spawnSync(['git', 'log', '-1', '--format=%s'], { cwd: WS })
	.stdout.toString()
	.trim();
const pr =
	REF === 'refs/heads/main'
		? landedPr({
				sha: SHA,
				subject,
				lookup: githubLookup(process.env.GITHUB_REPOSITORY ?? REPOSITORY)
			})
		: null;
// I-14: the merge activates the gate changes its intent proposed, before main is planned.
if (pr) await tolerant('gate.apply', () => callLive('gate.apply', { pr }));
// I-379: the push that lands a revert puts back the gate versions the reverted merges applied,
// before main is planned: code and gate versions leave main together.
const reverted =
	REF === 'refs/heads/main'
		? revertedShas(
				Bun.spawnSync(['git', 'log', '-1', '--format=%B'], { cwd: WS }).stdout.toString()
			)
		: [];
if (reverted.length) {
	const r = await tolerant('gate.revert', () =>
		callLive<{ restored: string[] }>('gate.revert', { shas: reverted })
	);
	if (r) console.log(`Revert landed: ${r.restored.join(', ') || 'no gate version'} put back`);
}

await measureGates();
// Its intent becomes merged (I-9).
if (REF === 'refs/heads/main') {
	if (pr) {
		// I-272: the paths the merge touched, from this checkout, for the signer's review.
		const diff = Bun.spawnSync(['git', 'diff', '--name-only', 'HEAD^', 'HEAD'], { cwd: WS });
		const paths = diff.success
			? diff.stdout.toString().split('\n').filter(Boolean).slice(0, 5000)
			: undefined;
		if (!paths) console.log('::warning::git diff HEAD^ failed; the Proposal shows areas unknown.');
		const r = await tolerant('state.merged', () =>
			callLive<{ moved: string[] }>('state.merged', { pr, paths })
		);
		if (r)
			console.log(`PR #${pr} landed: ${r.moved.join(', ') || 'no intent in working'} -> merged`);
	} else console.log(`::error::No PR landed ${SHA.slice(0, 7)} "${subject}"; no intent moved.`);
	const red = results.filter((r) => r.verdict && !r.verdict.pass);
	if (red.length) await blame(red.map((r) => ({ gate: r.gate, limit: r.verdict!.limit })));
	else await syncStates();
}

/** Starts this workspace's API on PGlite, as `sha`, and runs the failed smoke checks on it. */
async function smokeLocally(sha: string, failed: string[]) {
	const port = 8790;
	const env = {
		PATH: process.env.PATH ?? '',
		HOME: process.env.HOME ?? '/tmp',
		PORT: String(port),
		MAIA_DB_DIR: 'memory://',
		MAIA_FILES_DIR: `/tmp/maia-train-${sha.slice(0, 7)}`,
		MAIA_COMMIT: sha,
		AUTH_URL: 'http://localhost:9'
	};
	// I-306: the older commit runs as a lane's user. It keeps the network, as smoke reaches it on
	// localhost: it is still kept from the runner's environment, its files and its token.
	const lane = sandboxOn() ? laneIds(0) : null;
	const box = lane ? laneRun(lane, WS) : null;
	const p = Bun.spawn(
		lane && box
			? sandboxCommand(['bun', 'api/dev.ts'], {
					lane,
					env: { ...env, ...box.env },
					view: box.view,
					network: true
				})
			: ['bun', 'api/dev.ts'],
		{ cwd: WS, stdout: 'ignore', stderr: 'ignore', env: box ? { PATH: env.PATH } : env }
	);
	try {
		const url = `http://localhost:${port}`;
		await retry(
			async () => {
				const r = await fetch(`${url}/health`);
				if (!r.ok) throw new Error(`health ${r.status}`);
			},
			{ attempts: Number.POSITIVE_INFINITY, baseMs: 250, maxMs: 2_000, deadlineMs: 60_000 }
			// a health that never answers is reported by the smoke run below
		).catch(() => {});
		return (await smoke(url, sha)).filter((f) => failed.includes(f));
	} finally {
		p.kill();
		await p.exited;
		box?.done();
	}
}

/**
 * I-24: next is red after a promotion. Bisect the train (main's commits the merge carried)
 * by running each candidate's API locally; the guilty intent goes back to working and the
 * revert job reverts it on main. Returns whether someone was blamed.
 */
async function blameTrain(failed: string[]): Promise<boolean> {
	const range = trainRange(WS, 'HEAD');
	if (!range) {
		console.log('::warning::next is red, but this push is no promotion merge: nobody blamed');
		return false;
	}
	const probe = async (sha: string) => {
		checkoutAt(sha);
		return (await smokeLocally(sha, failed)).length === 0;
	};
	let why = '';
	const guilty = await findGuilty({
		dir: WS,
		good: range.good,
		bad: range.bad,
		check: probe,
		say: (w) => (why = w)
	});
	Bun.spawnSync(['git', 'checkout', '-qf', SHA], { cwd: WS });
	if (!guilty || guilty.pr == null) {
		console.log(
			`::warning::next is red (${failed.join(', ')}) but no train commit is to blame (${why || 'no PR'}): the whole train waits`
		);
		return false;
	}
	console.log(`Red train on next: blamed ${guilty.sha.slice(0, 7)} "${guilty.subject}"`);
	const r = await tolerant('state.red_train', () =>
		callLive<{ moved: string[] }>('state.red_train', {
			pr: guilty.pr,
			sha: guilty.sha,
			checks: failed
		})
	);
	// I-321: live opens the revert PR itself.
	if (r)
		console.log(`PR #${guilty.pr}: ${r.moved.join(', ') || 'no intent in the train'} -> working`);
	return true;
}

/**
 * I-10: main is red. Bisect main's commits since the last green one, re-running only the
 * failing gates (not reported: probes are evidence, not verdicts), and hand the guilty
 * intent back to working.
 */
async function blame(red: { gate: Gate; limit: number }[]) {
	const last = await tolerant('state.last_green', () =>
		callLive<{ sha: string | null }>('state.last_green', {})
	);
	if (!last) return;
	const good = last.sha;
	// Held to the same limit the judge used (the rule tightened by the baseline).
	const passes = (g: Gate, limit: number, value: number) =>
		judgeValue(`${g.rule.split(' ')[0]} ${limit}`, value, null).pass;
	const probe = async (sha: string) => {
		checkoutAt(sha);
		for (const { gate, limit } of red) {
			await placeSource(gate);
			if (!passes(gate, limit, (await measure(gate)).value)) return false;
		}
		return true;
	};
	let why = '';
	const guilty = await findGuilty({ dir: WS, good, bad: SHA, check: probe, say: (w) => (why = w) });
	Bun.spawnSync(['git', 'checkout', '-qf', SHA], { cwd: WS });
	const names = red.map((r) => r.gate.name);
	if (!guilty) {
		console.log(`::warning::${names.join(', ')} red on main, but nobody blamed: ${why}`);
		return;
	}
	console.log(`Red on main: blamed ${guilty.sha.slice(0, 7)} "${guilty.subject}"`);
	if (guilty.pr == null) return;
	const r = await tolerant('state.red', () =>
		callLive<{ moved: string[] }>('state.red', { pr: guilty.pr, sha: guilty.sha, gates: names })
	);
	// I-321: live opens the revert PR itself, through its outbox.
	if (r) console.log(`PR #${guilty.pr}: ${r.moved.join(', ') || 'no delivered intent'} -> working`);
}

await finishRun();
await exitStage(results.every((r) => r.verdict?.pass) && !diverged.length ? 0 : 1);
