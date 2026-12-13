// I-208 (dead code, families 1 and 2 of the verification ladder): code nothing reaches is code
// someone still reads, updates and trusts. Counts, in api, src, scripts, delivery and mods:
//   - an export whose name appears in no other file and nowhere else in its own file;
//   - a source file whose path or name no other file (code, package.json, configs, workflows) names.
// Not counted: SvelteKit's route files (+page, +layout, +server and their exports), and an export
// whose doc comment begins with "kept:" and says why (a name a pinned gate version imports).
// Delete what is dead instead. Must be 0.
import { files, report, text } from './lib';

const code = files(
	'api',
	'src',
	'scripts',
	'delivery',
	'mods',
	'gates',
	'test',
	'e2e',
	'db'
).filter((f) => /\.(ts|tsx|svelte|js|json)$/.test(f));
const config = files('package.json', 'vite.config.ts', 'playwright.config.ts', '.github').filter(
	(f) => text(f)
);
const texts = new Map([...code, ...config].map((f) => [f, text(f)]));
const elsewhere = (f: string, re: RegExp) => [...texts].some(([g, t]) => g !== f && re.test(t));
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sources = code.filter(
	(f) =>
		/^(api|src|scripts|delivery|mods)\//.test(f) &&
		/\.(ts|tsx|svelte)$/.test(f) &&
		!/\.(test|d)\.tsx?$/.test(f) &&
		!/\/\+[\w.@-]+$/.test(f) &&
		!/^src\/(app|hooks\.[\w]+)\./.test(f)
);

const found: string[] = [];
for (const f of sources) {
	const src = texts.get(f) ?? '';
	const stem = f.replace(/\.(ts|tsx|svelte)$/, '').replace(/\/index$/, '');
	const base = stem.split('/').pop() ?? stem;
	const named = new RegExp(`['"\`/]${esc(base)}(\\.(ts|tsx|svelte|js))?['"\`]|${esc(stem)}`);
	if (!elsewhere(f, named)) {
		found.push(`${f} is reached from nowhere: delete it, or import or run it (I-208).`);
		continue;
	}
	for (const m of src.matchAll(
		/(\/\*\*(?:(?!\*\/)[^])*\*\/\s*)?^export (?:async )?(?:function|const|let|class|type|interface|enum) (\w+)/gm
	)) {
		if (m[1]?.includes('kept:')) continue;
		const name = m[2];
		const word = new RegExp(`\\b${esc(name)}\\b`, 'g');
		if (elsewhere(f, new RegExp(`\\b${esc(name)}\\b`)) || (src.match(word)?.length ?? 0) > 1)
			continue;
		found.push(
			`${f}:${src.slice(0, m.index).split('\n').length + (m[1]?.split('\n').length ?? 1) - 1} exports ${name}, which nothing uses: delete it, or say why in a "kept:" doc comment (I-208).`
		);
	}
}
report(found);
