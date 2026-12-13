// Offline review of the exact committed inventory. Only Live can authorize delivery.
import { readFileSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parsePreview } from '../api/gates/preview';
import { plan } from '../api/gates/snapshot';
import { checkout, verifyIntegration } from './checkout';

export function review(ws: string, base: string, file: string) {
	const { intent, mapping } = parsePreview(JSON.parse(readFileSync(file, 'utf8')));
	const inventory = checkout(ws, base, undefined, mapping);
	return { intent, mapping, inventory, p: plan(mapping, inventory) };
}

if (import.meta.main) {
	if (![3, 4].includes(process.argv.length))
		throw Error('Usage: bun run delivery:rehearse preview.json [integration.json]');
	const integration =
		process.argv.length === 4
			? verifyIntegration(realpathSync('.'), JSON.parse(readFileSync(process.argv[3], 'utf8')))
			: undefined;
	const base =
		integration?.merge ?? execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
	const { intent, mapping, inventory, p } = review('.', base, process.argv[2]);
	console.log(
		JSON.stringify({
			intent,
			integration,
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
