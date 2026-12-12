import { testFile } from './verify';
// Offline conversion of a gate.preview and its source exports. Never authorizes a release.
// Preview prefixes detect mismatches only. Activation requires full signed hashes from Live.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { defHash } from '../api/gates/def-hash';
import { bind, plan, sourceHash, type Check } from '../api/gates/snapshot';
import { z } from 'zod';

const prefix = z.string().regex(/^[a-f0-9]{12}$/);
const row = z.tuple([
	z.string(),
	z.enum(['test', 'metric', 'proof']),
	z.string(),
	z.string().nullable(),
	z.string(),
	z.number(),
	z.number().nullable(),
	z.number().nullable(),
	prefix,
	prefix
]);
const source = z.object({ path: z.string(), base64: z.string() });
const read = (file: string) =>
	z
		.object({
			results: z.array(
				z.object({ ok: z.literal(true), op: z.literal('gate.preview'), result: z.unknown() })
			)
		})
		.parse(JSON.parse(readFileSync(file, 'utf8')))
		.results.map((r) => r.result);
const [preview, ...blobs] = process.argv.slice(2).flatMap(read);
const { intent, columns, gates } = z
	.object({ intent: z.string(), columns: z.array(z.string()), gates: z.array(row) })
	.parse(preview);
if (columns.join() !== 'name,runner,path,test,rule,tolerance,baseline,main,def,source')
	throw Error('Unexpected columns');
const sources = new Map<string, z.infer<typeof source>>();
for (const input of blobs) {
	const batch = z
		.object({ intent: z.literal(intent), sources: z.record(z.string(), source) })
		.parse(input);
	for (const [key, value] of Object.entries(batch.sources)) {
		if (sources.has(key)) throw Error('Duplicate source ' + key);
		sources.set(key, value);
	}
}
const mapping = gates.map(
	([name, runner, path, filter, rule, tolerance, baseline, , def, hash]) => {
		const blob = sources.get(name);
		if (!blob || blob.path !== path) throw Error('Missing source ' + name);
		sources.delete(name);
		const source_hash = sourceHash(Buffer.from(blob.base64, 'base64'));
		const original = defHash({
			runner,
			spec: filter ? { path, name: filter } : { path },
			source_hash,
			rule,
			tolerance
		});
		if (!original.startsWith(def) || !source_hash.startsWith(hash))
			throw Error('Version mismatch ' + name);
		const check: Check = {
			runner,
			source: source_hash,
			filter: filter ?? undefined,
			rule,
			tolerance,
			baseline
		};
		return { name, original, ...bind(check, path) };
	}
);
if (sources.size) throw Error('Unplanned sources');
const files = execFileSync('git', ['ls-files', '-z', 'test', 'gates'])
	.toString()
	.split('\0')
	.filter((f) => /\.(test|spec)\.[jt]sx?$/.test(f));
const inventory = files.map((f) => testFile(sourceHash(readFileSync(f)), f));
const p = plan(mapping, inventory);
console.log(
	JSON.stringify({
		intent,
		policy: p.policy,
		required: p.required.length,
		unique: new Set(mapping.map((r) => r.definition)).size,
		tracked: files.length,
		extra: p.candidate.length,
		mapping
	})
);
