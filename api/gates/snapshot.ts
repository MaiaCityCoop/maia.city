// Live constructs this plan from its policy and the candidate's immutable Git inventory.
// Only authenticated measurements bound to that snapshot may reach verdicts().
import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex } from '@noble/hashes/utils.js';

import { judgeValue } from './rule';

import { canonical, defHash } from './def-hash';

export const sourceHash = (bytes: Uint8Array) => bytesToHex(blake3(bytes));
export const digest = (kind: string, data: unknown) =>
	sourceHash(new TextEncoder().encode(canonical([kind, data])));
const valid = (hash: string) => /^[a-f0-9]{64}$/.test(hash);
export type Check = {
	runner: 'test' | 'metric' | 'proof';
	filter?: string;
	source: string;
	rule: string;
	baseline: number | null;
	tolerance: number;
};
/** null: an old version that could not run on the new tree. No check that decides may be null. */
export type Reading = { key: string; value: number | null };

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
export function validMountPath(path: string) {
	return (
		/^[a-zA-Z0-9_][a-zA-Z0-9_./-]*$/.test(path) &&
		!path.split('/').some((s) => !s || s === '.' || s === '..')
	);
}

// The materialization manifest is the only link between a blob and the filesystem.
// Keep distinct placements separate even when the bytes match (relative imports).
export function bind(check: Check, path: string) {
	const mount = digest('mount', [path, check.source]);
	const definition = version(check);
	const key = digest('obligation', [definition, mount, check.baseline]);
	return { key, definition, mount, check, path };
}
export type Bound = ReturnType<typeof bind>;

const byKey = (a: Bound, b: Bound) => a.key.localeCompare(b.key);

// `old`: replaced or removed versions that only inform the signer. They never enter a verdict.
export function plan(policy: Bound[], inventory: Bound[], old: Bound[] = []) {
	if (!policy.length || !inventory.length) throw Error('Incomplete inventory');
	const checks = new Map(policy.map((g) => [g.key, g]));
	if (checks.size !== policy.length) throw Error('Duplicate policy obligation');
	const candidate = inventory.filter((g) => !checks.has(g.key)).sort(byKey);
	if (new Set(candidate.map((g) => g.key)).size !== candidate.length)
		throw Error('Duplicate test obligation');
	const decides = new Set([...policy, ...candidate].map((g) => g.key));
	if (new Set(old.map((g) => g.key)).size !== old.length || old.some((g) => decides.has(g.key)))
		throw Error('Duplicate old version');
	// Match Live's restored order so a shuffled preview cannot change test batches.
	const required = [...checks.keys()].sort();
	return {
		protected: required.map((key) => checks.get(key)!),
		candidate,
		required,
		old: [...old].sort(byKey),
		policy: digest('policy', required)
	};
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
	const old = p.old.map((c) => c.key).sort();
	return digest('manifest', [
		p.policy,
		p.candidate.map((c) => c.key).sort(),
		inputs,
		...(old.length ? [old] : [])
	]);
}

export class InvalidMeasurements extends Error {}
export function verdicts(
	p: Plan,
	reports: Reading[],
	snapshot: string,
	manifest: string,
	bundle: string
) {
	const measurements = new Map(reports.map((r) => [r.key, r.value]));
	const old = new Set(p.old.map((g) => g.key));
	const checks = [...p.protected, ...p.candidate, ...p.old].sort(byKey);
	if (
		!valid(manifest) ||
		!valid(bundle) ||
		!checks.length ||
		measurements.size !== reports.length ||
		measurements.size !== checks.length
	)
		throw new InvalidMeasurements('Wrong measurement set');
	const ordered = checks.map(({ check: g, key }) => {
		const value = measurements.get(key);
		if (value === null && old.has(key)) return { key, value, limit: null, pass: false };
		if (value === undefined || value === null || !Number.isFinite(value))
			throw new InvalidMeasurements(`Missing measurement ${key}`);
		const { limit, pass } = judgeValue(g.rule, value, g.baseline, g.tolerance);
		return { key, value, limit, pass };
	});
	const proof = digest('proof', [snapshot, manifest, bundle, ordered]);
	// An old version is bound by the proof and shown to the signer. It decides nothing.
	const decides = ordered.filter((r) => !old.has(r.key));
	return {
		proof,
		results: Object.fromEntries(decides.map((r) => [r.key, r.pass])),
		ordered
	};
}

// Resolve only immutable keys selected by Live. Recompute all stored identifiers.
export function restore(job: {
	policy: string;
	required: string[];
	extra: string[];
	/** Keys of the old versions that only inform the signer. */
	informs?: string[];
	definitions: Pick<Bound, 'key' | 'mount' | 'check' | 'path'>[];
}): Plan {
	const records = new Map(
		job.definitions.map(({ key, mount, check, path }) => {
			const g = bind(check, path);
			if (mount !== g.mount || g.key !== key) throw Error('Damaged check definition');
			return [key, g];
		})
	);
	const get = (key: string) => {
		const g = records.get(key);
		if (!g) throw Error('Missing check definition');
		return g;
	};
	const old = job.informs ?? [];
	const all = [...job.required, ...job.extra, ...old];
	if (
		records.size !== job.definitions.length ||
		records.size !== all.length ||
		records.size !== new Set(all).size ||
		digest('policy', job.required) !== job.policy
	)
		throw Error('Invalid registry');
	return {
		policy: job.policy,
		required: job.required,
		protected: job.required.map(get),
		candidate: job.extra.map(get),
		old: old.map(get)
	};
}
