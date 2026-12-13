// G (I-27) Backoff with jitter: every wait-and-retry goes through one helper (scripts/retry.ts
// or api/retry.ts). Counts other sleeps: Bun.sleep(, sleep(, new Promise(r => setTimeout(.
import { files, text } from './lib';
const HELPERS = [/^scripts\/retry\.ts$/, /^api\/retry\.ts$/];
const re = /\bBun\.sleep\(|\bsleep\(|new Promise\(\s*\(?\w*\)?\s*=>\s*setTimeout\(/g;
let n = 0;
for (const f of files('api', 'src', 'scripts').filter((f) => /\.(ts|svelte)$/.test(f))) {
	if (HELPERS.some((s) => s.test(f))) continue;
	const hits = (text(f).match(re) ?? []).length;
	if (hits) console.error(f, hits);
	n += hits;
}
console.log(n);
