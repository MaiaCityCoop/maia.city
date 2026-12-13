// I-182 (rule 57 of I-175): every prompt a model reads is a versioned entry of api/prompts.ts
// (id and version, its text locked by hash in test/golden/prompts.json), and only api/ai.ts turns
// one into a system message. Counts system messages written anywhere else in api, scripts, mods
// and src: { role: 'system', ... }. Give ask() a prompt from api/prompts.ts, or a mid-turn note
// through note(), instead. Must be 0.
import { files, text as read } from './lib';

const SYSTEM = /\brole\s*:\s*['"`]system['"`]/g;

let count = 0;
for (const f of files('api', 'scripts', 'mods', 'src')) {
	const path = f.replaceAll('\\', '/');
	if (!/\.(ts|svelte)$/.test(path) || path.endsWith('.test.ts') || path === 'api/ai.ts') continue;
	const src = read(f);
	for (const m of src.matchAll(SYSTEM)) {
		count++;
		console.error(
			`${path}:${src.slice(0, m.index).split('\n').length} writes a system prompt outside api/ai.ts: define it in api/prompts.ts with an id and version and pass it to ask() (rule 57, I-182).`
		);
	}
}
console.log(count);
