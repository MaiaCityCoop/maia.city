// Offline review of the exact committed inventory. Only Live can authorize delivery.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parsePreview } from '../api/gates/preview';
import { plan } from '../api/gates/snapshot';
import { checkout } from './checkout';

if (process.argv.length !== 3) throw Error('Usage: bun run delivery:rehearse preview.json');
const { intent, mapping } = parsePreview(JSON.parse(readFileSync(process.argv[2], 'utf8')));
const base = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const inventory = checkout('.', base, undefined, mapping);
const p = plan(mapping, inventory);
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
