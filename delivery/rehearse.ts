// Offline review of the exact committed inventory. Only Live can authorize delivery.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parsePreview } from '../api/gates/preview';
import { plan } from '../api/gates/snapshot';
import { checkout } from './checkout';

export function review(ws: string, base: string, file: string) {
	const { intent, mapping } = parsePreview(JSON.parse(readFileSync(file, 'utf8')));
	const inventory = checkout(ws, base, undefined, mapping);
	return { intent, mapping, inventory, p: plan(mapping, inventory) };
}

if (import.meta.main) {
	if (process.argv.length !== 3) throw Error('Usage: bun run delivery:rehearse preview.json');
	const base = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
	const { intent, mapping, inventory, p } = review('.', base, process.argv[2]);
	console.log(
		JSON.stringify({
			intent,
			base,
			policy: p.policy,
			required: p.required.length,
			unique: new Set(mapping.map((r) => r.definition)).size,
			tracked: inventory.length,
			extra: p.candidate.length,
			mapping
		})
	);
}
