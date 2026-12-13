// G (I-27) Code under api/ runs on Node 24 in Neon Functions: no Bun-only APIs there
// (api/dev.ts and api/local.ts run only under Bun). Counts uses of Bun.* and bun: imports.
import { files, text } from './lib';
let n = 0;
for (const f of files('api').filter((f) => f.endsWith('.ts'))) {
	if (f === 'api/dev.ts' || f === 'api/local.ts') continue;
	const src = text(f);
	n += (src.match(/\bBun\.|from ['"]bun(:[\w-]+)?['"]/g) ?? []).length;
}
console.log(n);
