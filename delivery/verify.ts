import { readFileSync, realpathSync, lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import { batches, measureBatch } from '../scripts/gate-measure';
import { inParallel } from '../scripts/pool';
import { bind, sourceHash, validMountPath, type Bound } from '../api/gates/snapshot';
export type Assignment = { checks: Bound[] };
export type SnapshotAssignment = Assignment & { protectedCount: number };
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

type Reading = Awaited<ReturnType<typeof collect>>[number];
/** One evidence set from all shards. A missing, empty or repeated part is no evidence at all. */
export function joinReadings(parts: unknown[]) {
	if (parts.length !== SHARDS || parts.some((p) => !Array.isArray(p) || !p.length))
		throw Error('Incomplete evidence');
	const readings = parts.flat() as Reading[];
	if (new Set(readings.map((r) => r.key)).size !== readings.length)
		throw Error('Repeated evidence');
	return readings;
}
