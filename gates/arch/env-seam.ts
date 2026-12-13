// G (I-27) Seam: environments differ only in adapters. Counts branching on the environment
// (config.env, config.isAccountSystem, ctx.env, ctx.isAccountSystem, process.env.*) outside the
// seams: api/config.ts, api/adapters/, src/lib/live/, and the entry points that read settings.
import { files, text } from './lib';
const SEAMS = [
	/^api\/config\.ts$/,
	/^api\/adapters\//,
	/^src\/lib\/live\//,
	/^api\/(dev|local|fn|migrate)\.ts$/
];
const re = /\b(config|ctx)\.(env|isAccountSystem)\b|\bprocess\.env\b/g;
let n = 0;
for (const f of files('api', 'src').filter((f) => /\.(ts|svelte)$/.test(f))) {
	if (SEAMS.some((s) => s.test(f))) continue;
	const hits = (text(f).match(re) ?? []).length;
	if (hits) console.error(f, hits);
	n += hits;
}
console.log(n);
