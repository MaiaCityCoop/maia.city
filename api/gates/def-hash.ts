// A gate version's name: the BLAKE3 hash of its canonical definition.
import { blake3 } from '@noble/hashes/blake3.js';
import { bytesToHex } from '@noble/hashes/utils.js';

export type GateDef = {
	runner: string;
	spec: Record<string, unknown>;
	rule: string;
	tolerance: number;
	source_hash: string;
};

function sorted(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(sorted).join(',')}]`;
	if (value && typeof value === 'object')
		return `{${Object.keys(value)
			.sort()
			.map((k) => `${JSON.stringify(k)}:${sorted((value as Record<string, unknown>)[k])}`)
			.join(',')}}`;
	return JSON.stringify(value);
}

/**
 * JSON with object keys sorted at every level, so equal definitions hash equally. It reads the value
 * as JSON gives it back, because that is what the database keeps: a field that is undefined, a Date
 * or a NaN would otherwise hash as something nobody can read again, and no signature over it holds.
 */
export const canonical = (value: unknown) => sorted(JSON.parse(JSON.stringify(value)));

export function defHash(def: GateDef): string {
	const { runner, spec, rule, tolerance, source_hash } = def;
	return bytesToHex(
		blake3(new TextEncoder().encode(canonical({ runner, spec, rule, tolerance, source_hash })))
	);
}
