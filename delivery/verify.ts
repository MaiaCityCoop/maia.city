// Live constructs this plan from its policy and the candidate's immutable Git inventory.
// Only authenticated measurements bound to that snapshot may reach verdicts().
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex } from '@noble/hashes/utils.js';

import { judgeValue } from '../api/gates/rule';
import { batches, measureBatch, type Measurable } from '../scripts/gate-measure';
import { inParallel } from '../scripts/pool';

import { canonical, defHash } from '../api/gates/def-hash';

export const sourceHash = (bytes: Uint8Array) => bytesToHex(blake3(bytes));
export const digest = (kind: string, data: unknown) =>
	sourceHash(new TextEncoder().encode(canonical([kind, data])));
const valid = (hash: string) => /^[a-f0-9]{64}$/.test(hash);
export type Check = {
	runner: Measurable['runner'];
	filter?: string;
	source: string;
	rule: string;
	baseline: number | null;
	tolerance: number;
};
export type Reading = { key: string; value: number };

// A version identifies the assertion itself. Relocation does not change it.
export function version(g: Check) {
	if (
		!valid(g.source) ||
		!Number.isFinite(g.tolerance) ||
		(g.baseline !== null && !Number.isFinite(g.baseline))
	)
		throw Error('Invalid check');
	return defHash({
		runner: g.runner,
		spec: g.filter ? { name: g.filter } : {},
		rule: g.rule,
		tolerance: g.tolerance,
		source_hash: g.source
	});
}
// The materialization manifest is the only link between a blob and the filesystem.
// Keep distinct placements separate even when the bytes match (relative imports).
export function bind(check: Check, path: string) {
	const mount = digest('mount', [path, check.source]);
	return obligation(check, mount);
}
function obligation(check: Check, mount: string) {
	const definition = version(check);
	const key = digest('obligation', [definition, mount, check.baseline]);
	return { key, definition, mount, check };
}
type Bound = ReturnType<typeof bind>;
export type Locations = Map<string, string>;
export function testFile(source: string, path: string) {
	return bind({ source, runner: 'test', rule: '== 1', baseline: null, tolerance: 0 }, path);
}
export function plan(policy: Bound[], inventory: Bound[]) {
	if (!policy.length || !inventory.length) throw Error('Incomplete inventory');
	const keys = new Set(policy.map((g) => g.key));
	if (keys.size !== policy.length) throw Error('Duplicate policy obligation');
	const candidate = inventory.filter((g) => !keys.has(g.key));
	if (new Set(candidate.map((g) => g.key)).size !== candidate.length)
		throw Error('Duplicate test obligation');
	const required = [...keys].sort();
	return { protected: policy, candidate, required, policy: digest('policy', required) };
}
export type Plan = ReturnType<typeof plan>;
export function manifest(
	p: Plan,
	inputs: {
		tree: string;
		dependencies: string;
		toolchain: string;
		runner: string;
		environment: string;
	}
) {
	if (
		![inputs.tree, inputs.dependencies, inputs.toolchain, inputs.runner, inputs.environment].every(
			valid
		)
	)
		throw Error('Incomplete inputs');
	return digest('manifest', [p.policy, p.candidate.map((c) => c.key).sort(), inputs]);
}

export async function collect(ws: string, checks: Bound[], locations: Locations, lanes: number) {
	if (!Number.isSafeInteger(lanes) || lanes < 1) throw Error('Invalid lane count');
	const tasks = checks.map(({ key, mount, check }) => {
		const path = locations.get(mount);
		if (
			!path ||
			!/^[a-zA-Z0-9_][a-zA-Z0-9_./-]*$/.test(path) ||
			path.split('/').includes('..') ||
			bind(check, path).key !== key ||
			sourceHash(readFileSync(join(ws, path))) !== check.source
		)
			throw Error('Source mismatch ' + key);
		return { key, runner: check.runner, spec: { path, name: check.filter } };
	});
	const groups = batches(tasks, lanes);
	const rows = await inParallel(groups, lanes, (group, lane) => measureBatch(ws, group, lane));
	return rows.flatMap((r) => Array.from(r, ([g, m]) => ({ key: g.key, value: m.value })));
}

export function verdicts(
	p: Plan,
	reports: Reading[],
	snapshot: string,
	manifest: string,
	bundle: string
) {
	const measurements = new Map(reports.map((r) => [r.key, r.value]));
	const checks = [...p.protected, ...p.candidate].sort((a, b) => a.key.localeCompare(b.key));
	if (
		!valid(manifest) ||
		!valid(bundle) ||
		!checks.length ||
		measurements.size !== reports.length ||
		measurements.size !== checks.length
	)
		throw Error('Wrong measurement set');
	const ordered = checks.map(({ check: g, key }) => {
		const value = measurements.get(key);
		if (value === undefined || !Number.isFinite(value)) throw Error('Missing measurement ' + key);
		const { limit, pass } = judgeValue(g.rule, value, g.baseline, g.tolerance);
		return { key, value, limit, pass };
	});
	const proof = digest('proof', [snapshot, manifest, bundle, ordered]);
	return { proof, results: Object.fromEntries(ordered.map((r) => [r.key, r.pass])) };
}

// Resolve only immutable keys selected by Live. Recompute all stored identifiers.
export function restore(job: {
	policy: string;
	required: string[];
	extra: string[];
	definitions: Pick<Bound, 'key' | 'mount' | 'check'>[];
}): Plan {
	const records = new Map(
		job.definitions.map(({ key, mount, check }) => {
			const g = obligation(check, mount);
			if (!valid(mount) || g.key !== key) throw Error('Damaged check definition');
			return [key, g];
		})
	);
	const get = (key: string) => {
		const g = records.get(key);
		if (!g) throw Error('Missing check definition');
		return g;
	};
	if (
		records.size !== job.definitions.length ||
		records.size !== job.required.length + job.extra.length ||
		records.size !== new Set([...job.required, ...job.extra]).size ||
		digest('policy', job.required) !== job.policy
	)
		throw Error('Invalid registry');
	return {
		policy: job.policy,
		required: job.required,
		protected: job.required.map(get),
		candidate: job.extra.map(get)
	};
}
