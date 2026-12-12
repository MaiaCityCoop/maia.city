// I-180 (rule 31 of I-175): one error taxonomy. What is thrown is an Error: an OpError (api/ops/
// registry.ts) when the caller can act on it (a status and a code it sees), any other Error for a
// fault (answered as internal and logged). Counts, in api, scripts, mods and src, throws of anything
// else: a string, a template, a number, an object or array literal, null or undefined, which carry
// no stack and no code. Throw new OpError(status, code) or new Error(message). Must be 0.
import { files, text as read } from './lib';

const LITERAL = /\bthrow\s+(?:['"`]|-?\d|\{|\[|null\b|undefined\b|true\b|false\b)/;

let count = 0;
for (const f of files('api', 'scripts', 'mods', 'src')) {
	const path = f.replaceAll('\\', '/');
	if (!/\.(ts|tsx|svelte|mjs)$/.test(path) || path.endsWith('.test.ts')) continue;
	read(f)
		.split('\n')
		.forEach((line, i) => {
			const t = line.trim();
			if (t.startsWith('//') || t.startsWith('*') || !LITERAL.test(t)) return;
			count++;
			console.error(
				`${path}:${i + 1} throws something that is not an Error: throw new OpError(status, code) for the caller, or new Error(message) for a fault (rule 31, I-175).`
			);
		});
}
console.log(count);
