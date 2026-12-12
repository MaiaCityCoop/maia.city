import { readFileSync, realpathSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { batches, measureBatch } from '../scripts/gate-measure';
import { inParallel } from '../scripts/pool';
import { bind, sourceHash, type Bound } from '../api/gates/snapshot';
export type Assignment = { checks: Bound[]; sources: Record<string, string> };
// Only materialize missing protected files inside the disposable checkout.
// Never overwrite a candidate file, follow a symlink or install unverified bytes.
export function materialize(ws: string, { checks, sources }: Assignment) {
	const root = realpathSync(ws);
	return checks.map(({ key, mount, check, path }) => {
		const expected = bind(check, path);
		if (
			!/^[a-zA-Z0-9_][a-zA-Z0-9_./-]*$/.test(path) ||
			path.split('/').some((s) => !s || s === '..' || s === '.') ||
			expected.key !== key ||
			expected.mount !== mount
		)
			throw Error('Invalid mount ' + key);
		const file = resolve(root, path);
		if (!existsSync(file)) {
			const locked = sources[check.source];
			if (!locked || realpathSync(dirname(file)) !== dirname(file))
				throw Error('Missing source ' + key);
			const bytes = Buffer.from(locked, 'base64');
			if (sourceHash(bytes) !== check.source) throw Error('Corrupt source ' + key);
			writeFileSync(file, bytes, { flag: 'wx' });
		}
		if (realpathSync(file) !== file || sourceHash(readFileSync(file)) !== check.source)
			throw Error('Source mismatch ' + key);
		return { key, runner: check.runner, spec: { path, name: check.filter } };
	});
}

export async function collect(ws: string, assignment: Assignment, lanes: number) {
	if (!Number.isSafeInteger(lanes) || lanes < 1) throw Error('Invalid lane count');
	const keys = new Set(assignment.checks.map((g) => g.key));
	if (!keys.size || keys.size !== assignment.checks.length) throw Error('Invalid assignment');
	const tasks = materialize(ws, assignment);
	const groups = batches(tasks, lanes);
	const rows = await inParallel(groups, lanes, (group, lane) => measureBatch(ws, group, lane));
	const readings = rows.flatMap((r) => Array.from(r, ([g, m]) => ({ key: g.key, value: m.value })));
	if (readings.length !== keys.size) throw Error('Incomplete measurements');
	return readings;
}

export function testFile(source: string, path: string) {
	return bind({ source, runner: 'test', rule: '== 1', baseline: null, tolerance: 0 }, path);
}
