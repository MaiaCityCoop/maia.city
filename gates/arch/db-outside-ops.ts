// G (I-27) Every query and mutation is an op: counts database calls (.query( / pool.) outside
// api/ops/, api/adapters/, api/migrations.ts.
import { files, text } from './lib';
const ALLOWED = [/^api\/ops\//, /^api\/adapters\//, /^api\/migrations\.ts$/];
let n = 0;
for (const f of files('api', 'src').filter((f) => /\.(ts|svelte)$/.test(f))) {
	if (ALLOWED.some((s) => s.test(f))) continue;
	const hits = (text(f).match(/\.query(<[^>]*>)?\(|\bpool\.(query|connect)\(/g) ?? []).length;
	if (hits) console.error(f, hits);
	n += hits;
}
console.log(n);
