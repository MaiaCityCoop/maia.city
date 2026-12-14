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
	const readings = rows.flatMap((r) => Array.from(r, ([g, m]) => ({ key: g.key, value: m.value })));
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
const COST = { proof: 12, metric: 2, test: 1 };
const BUILD = 20;
/**
 * The checks one runner measures: every check on exactly one, the heaviest placed first on the
 * least loaded. Shard 0 also builds the release. Every runner computes the same split from the
 * assignment Live gave, and Live accepts only the complete set.
 */
export function shardOf<C extends Pick<Bound, 'check'>>(
	checks: C[],
	shard: number,
	shards = SHARDS
) {
	if (!Number.isSafeInteger(shard) || shard < 0 || shard >= shards) throw Error('Invalid shard');
	const load = Array.from({ length: shards }, (_, i): number => (i ? 0 : BUILD));
	const mine: C[] = [];
	const cost = (c: C) => COST[c.check.runner];
	for (const c of [...checks].sort((a, b) => cost(b) - cost(a))) {
		const lightest = load.indexOf(Math.min(...load));
		load[lightest] += cost(c);
		if (lightest === shard) mine.push(c);
	}
	return mine;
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
