import { z } from 'zod';
import { defHash } from './def-hash';
import { parseRule } from './rule';
import { bind } from './snapshot';

export const PREVIEW_COLUMNS = [
	'name',
	'runner',
	'path',
	'test',
	'rule',
	'tolerance',
	'baseline',
	'main',
	'def',
	'source'
] as const;
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const row = z.tuple([
	z.string().regex(/^G-[1-9]\d*$/),
	z.enum(['test', 'metric', 'proof']),
	z.string().min(1),
	z.string().min(1).max(200).nullable(),
	z.string(),
	z.number(),
	z.number().nullable(),
	z.number().nullable(),
	hash,
	hash
]);
const preview = z.strictObject({
	intent: z.string().regex(/^I-[1-9]\d*$/),
	columns: z
		.array(z.string())
		.refine(
			(cols) =>
				cols.length === PREVIEW_COLUMNS.length && cols.every((c, i) => c === PREVIEW_COLUMNS[i]),
			'Unexpected columns'
		),
	gates: z.array(row).min(1)
});
const answer = z.union([
	preview,
	z
		.object({
			results: z.tuple([
				z.object({ op: z.literal('gate.preview'), ok: z.literal(true), result: preview })
			])
		})
		.transform(({ results }) => results[0].result)
]);

// Live hashes the location as part of the stored definition. Snapshot checks
// bind it separately. Verify the former before deriving the latter.
export function parsePreview(json: unknown) {
	const { intent, gates } = answer.parse(json);
	const names = new Set<string>();
	const mapping = gates.map(
		([name, runner, path, filter, rule, tolerance, baseline, , original, source]) => {
			if (names.has(name)) throw Error('Duplicate gate ' + name);
			names.add(name);
			parseRule(rule);
			const spec = filter ? { path, name: filter } : { path };
			if (defHash({ runner, spec, rule, tolerance, source_hash: source }) !== original)
				throw Error('Version mismatch ' + name);
			const check = { runner, source, rule, tolerance, baseline, ...(filter ? { filter } : {}) };
			return { name, original, ...bind(check, path) };
		}
	);
	return { intent, mapping };
}
