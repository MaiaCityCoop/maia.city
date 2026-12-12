// The frontend has one data layer, one set of UI primitives and tokens, and one formatter.
// Counts, in src:
// - error texts built outside the data layer (errorText( outside src/lib/data.svelte.ts);
// - .error and .empty rules in component styles (one global rule each in +layout.svelte);
// - refetch loops written by hand (setInterval in components);
// - dates, durations, hashes and plurals formatted in place (outside src/lib/format.ts);
// - font-size, letter-spacing and border-radius values written as literals instead of tokens.
// Prints the sum. Target 0.
import { parseCss, type AST } from 'svelte/compiler';
import { files as inputs, text as read } from './lib';

const files = inputs('src').filter((f) => /\.(ts|svelte)$/.test(f) && !f.endsWith('.test.ts'));
const styles = (t: string) =>
	[...t.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
const FORMAT =
	/toLocale(?:Date|Time)?String\(|\.slice\((?:0, 16|11, 16|0, 10|0, 7|0, 12)\)|=== 1 \? '[a-z]+' : '[a-z]+s'|\/ (?:60|3600|86400)\)/g;
// Check the complete value. A prefix check can count the space before a token as a literal
// and miss an actual literal after the first token. Reduce nested token fallbacks inside out.
function tokenized(value: string) {
	let next = value.trim().replace(/\s*!important$/i, '');
	do {
		value = next;
		next = value.replace(/var\(\s*--[\w-]+\s*(?:,\s*(?:0|inherit|50%)\s*)?\)/gi, '0');
	} while (next !== value);
	return /^(?:inherit|(?:0|50%)(?:\s+(?:0|50%))*)$/i.test(value);
}
function literals(nodes: AST.CSS.Block['children']): number {
	let total = 0;
	for (const node of nodes) {
		if (node.type !== 'Declaration') {
			if (node.block) total += literals(node.block.children);
		} else if (
			/^(font-size|letter-spacing|border-radius)$/i.test(node.property) &&
			!tokenized(node.value)
		)
			total++;
	}
	return total;
}
let total = 0;
const counts = { errorText: 0, stateRules: 0, loops: 0, format: 0, literals: 0 };
for (const f of files) {
	const t = read(f);
	const css = f.endsWith('.svelte') ? styles(t) : '';
	const layout = f === 'src/routes/+layout.svelte';
	const c = {
		errorText:
			f === 'src/lib/data.svelte.ts'
				? 0
				: (t.match(/\berrorText\(/g) ?? []).length - (/export function errorText/.test(t) ? 1 : 0),
		stateRules: layout ? 0 : (css.match(/(^|[\s,}])\.(?:error|empty)\s*[{,]/g) ?? []).length,
		loops: f.endsWith('.svelte') ? (t.match(/\bsetInterval\(/g) ?? []).length : 0,
		format: f === 'src/lib/format.ts' ? 0 : (t.match(FORMAT) ?? []).length,
		literals: layout || !css ? 0 : literals(parseCss(css).children)
	};
	const n = Object.values(c).reduce((a, b) => a + b, 0);
	if (n) console.error(`${f}: ${JSON.stringify(c)}`);
	for (const k of Object.keys(c) as (keyof typeof c)[]) counts[k] += c[k];
	total += n;
}
console.error(JSON.stringify(counts));
console.log(total);
