import { lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { batches, measure, measureBatch } from '../scripts/gate-measure';
import { inParallel } from '../scripts/pool';
import { bind, sourceHash, validMountPath, type Bound, type Reading } from '../api/gates/snapshot';
export type Assignment = { checks: Bound[] };
/** A replaced version with its bytes, to run once more on the new tree. */
type OldVersion = Bound & { bytes: string };
export type SnapshotAssignment = Assignment & { protectedCount: number; old?: OldVersion[] };
// The assigned files must already exist in the exact verified Git checkout.
export function verifySources(ws: string, { checks }: Assignment) {
	const root = realpathSync(ws);
	return checks.map(({ key, mount, check, path, definition }) => {
		const expected = bind(check, path);
		if (
			!validMountPath(path) ||
			expected.key !== key ||
			expected.definition !== definition ||
			expected.mount !== mount
		)
			throw Error('Invalid mount ' + key);
		const file = resolve(root, path);
		const info = lstatSync(file, { throwIfNoEntry: false });
		if (!info) throw Error('Missing source ' + key);
		if (
			!info.isFile() ||
			realpathSync(file) !== file ||
			sourceHash(readFileSync(file)) !== check.source
		)
			throw Error('Source mismatch ' + key);
		return { key, runner: check.runner, spec: { path, name: check.filter } };
	});
}

export async function collect(ws: string, assignment: Assignment, lanes: number) {
	if (!Number.isSafeInteger(lanes) || lanes < 1) throw Error('Invalid lane count');
	const keys = new Set(assignment.checks.map((g) => g.key));
	if (!keys.size || keys.size !== assignment.checks.length) throw Error('Invalid assignment');
	const tasks = verifySources(ws, assignment);
	const groups = batches(tasks, lanes);
	const rows = await inParallel(groups, lanes, (group, lane) => measureBatch(ws, group, lane));
	const measured = rows.flatMap((r) => [...r]);
	// What each check took, for the costs below. Only the path Live assigned, never its output.
	for (const [g, m] of measured) console.log(`${(m.ms / 1000).toFixed(1)} s ${g.spec.path}`);
	const readings = measured.map(([g, m]) => ({ key: g.key, value: m.value }));
	if (readings.length !== keys.size) {
		const seen = new Set(readings.map((r) => r.key));
		const missing = tasks.filter((t) => !seen.has(t.key)).map((t) => t.spec.path);
		throw Error('Incomplete measurements ' + JSON.stringify(missing));
	}
	return readings;
}

/**
 * I-467: what the replaced versions say about the new code. One after another, each alone in its own
 * process, written over the new file and taken away again. One that cannot run says null: the signer
 * reads that as a failure. It decides nothing, so it never stops the measurement.
 */
export async function collectOld(ws: string, old: OldVersion[]): Promise<Reading[]> {
	const root = realpathSync(ws);
	const readings: Reading[] = [];
	for (const { key, path, check, bytes } of old) {
		const source = Buffer.from(bytes, 'base64');
		if (
			!validMountPath(path) ||
			bind(check, path).key !== key ||
			sourceHash(source) !== check.source
		)
			throw Error('Invalid old version ' + key);
		const file = resolve(root, path);
		const now = lstatSync(file, { throwIfNoEntry: false });
		const kept = now?.isFile() ? readFileSync(file) : null;
		let value: number | null = null;
		try {
			mkdirSync(dirname(file), { recursive: true });
			if (!(realpathSync(dirname(file)) + sep).startsWith(root + sep))
				throw Error('Outside the tree');
			writeFileSync(file, source);
			const m = await measure(root, { runner: check.runner, spec: { path, name: check.filter } });
			if (Number.isFinite(m.value)) value = m.value;
		} catch (error) {
			console.warn('Old version unavailable', path, String(error));
		} finally {
			if (kept) writeFileSync(file, kept);
			else if (!now) rmSync(file, { force: true });
		}
		console.log(`old version ${value ?? 'did not run'} ${path}`);
		readings.push({ key, value });
	}
	return readings;
}

export function testFile(source: string, path: string) {
	return bind({ source, runner: 'test', rule: '== 1', baseline: null, tolerance: 0 }, path);
}

/** How many runners share one assignment; verify-snapshot.yml names each (I-457). */
export const SHARDS = 8;
/** The shards besides 0, whose evidence also carries the release. */
export const SHARES = Array.from({ length: SHARDS - 1 }, (_, n) => n + 1);
/**
 * What a check costs, in seconds on one lane. Measured on 2026-12-14, all checks one after another;
 * only what stands out is named, the rest takes about its runner's share. It decides where a check
 * runs, never whether: a stale number only makes one runner finish later than it could. Every run
 * prints what each check took (collect), so the next numbers come from there.
 */
const COST = { proof: 18, metric: 0.5, test: 0.15 }; // a proof also brings its toolchain
const BUILD = 4;
const SLOW = new Map<string, number>([
	['gates/actor-sim.test.ts', 7.9],
	['test/quality-measures.test.ts', 6.1],
	['test/snapshot-support.test.ts', 6.1],
	['test/gate-timeout.test.ts', 5.5],
	['gates/brain-engine-bugs.test.ts', 4.8],
	['gates/arch/typescript-only.ts', 4.6],
	['gates/arch/deprecated-apis.ts', 4.6],
	['gates/upkeep-actors.test.ts', 3.5],
	['gates/artifact-ingest.test.ts', 3.3],
	['gates/gate-sandbox.test.ts', 3.1],
	['gates/arch/floating-promises.ts', 3],
	['gates/arch/type-errors-scripts.ts', 2.9],
	['gates/fail-closed.test.ts', 2.5],
	['gates/arch/first-load.ts', 2.5],
	['test/measure-proofs.test.ts', 2.2],
	['gates/biome.test.ts', 1.8],
	['test/polar-fails-closed.test.ts', 1.6],
	['gates/fence-atomic.test.ts', 1.4],
	['test/egress.test.ts', 1.3],
	['gates/worker-queue.test.ts', 1.2],
	['gates/zernio-v2.test.ts', 1],
	['gates/forge-outbox.test.ts', 1],
	['gates/image-thumbnails.test.ts', 0.9],
	['test/snapshot-delivery-workflow.test.ts', 0.9],
	['gates/pre-push-tree.test.ts', 0.9]
]);
type Weighed = Pick<Bound, 'check' | 'path'>;
export const costOf = (c: Weighed) => SLOW.get(c.path) ?? COST[c.check.runner];
/** The checks with a number of their own. */
export const SLOW_PATHS = [...SLOW.keys()];
/**
 * The checks one runner measures: every check on exactly one, the heaviest placed first on the
 * least loaded. Shard 0 also builds the release. Every runner computes the same split from the
 * assignment Live gave, and Live accepts only the complete set.
 */
export function shardOf<C extends Weighed>(checks: C[], shard: number, shards = SHARDS) {
	if (!Number.isSafeInteger(shard) || shard < 0 || shard >= shards) throw Error('Invalid shard');
	const load = Array.from({ length: shards }, (_, i): number => (i ? 0 : BUILD));
	const mine: C[] = [];
	for (const c of [...checks].sort((a, b) => costOf(b) - costOf(a))) {
		const lightest = load.indexOf(Math.min(...load));
		load[lightest] += costOf(c);
		if (lightest === shard) mine.push(c);
	}
	// Dealt out like cards, so that consecutive checks (one batch, one lane) are not all the slow ones.
	const hands = Math.ceil(mine.length / 16);
	return Array.from({ length: hands }, (_, n) => mine.filter((_, i) => i % hands === n)).flat();
}

/** One evidence set from all shards. A missing, empty or repeated part is no evidence at all. */
export function joinReadings(parts: unknown[]) {
	if (parts.length !== SHARDS || parts.some((p) => !Array.isArray(p) || !p.length))
		throw Error('Incomplete evidence');
	const readings = parts.flat() as Reading[];
	if (new Set(readings.map((r) => r.key)).size !== readings.length)
		throw Error('Repeated evidence');
	return readings;
}

/**
 * I-488: every shard's evidence. What decides and what the old versions of replaced Security checks
 * say stay apart: Live answers a verdict for the first only. Refused before Live is asked when it is
 * not whole, because Live would record a result the run cannot confirm.
 */
export function loadReadings(dirs: string[]) {
	const read = (dir: string, file: string): unknown =>
		JSON.parse(readFileSync(resolve(dir, file), 'utf8'));
	const decides = joinReadings(dirs.map((dir) => read(dir, 'readings.json')));
	const old = dirs.map((dir) => read(dir, 'old.json'));
	if (old.some((part) => !Array.isArray(part))) throw Error('Incomplete evidence');
	const readings = [...decides, ...(old.flat() as Reading[])];
	if (new Set(readings.map((r) => r.key)).size !== readings.length)
		throw Error('Repeated evidence');
	return { decides, readings };
}
