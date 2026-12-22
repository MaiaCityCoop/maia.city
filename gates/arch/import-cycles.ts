// No import cycles. Builds the graph of static value imports between source
// files in api, src, scripts and mods (`import type` erases at build time and does not count) and
// counts the files that sit in a cycle, reporting each cycle once. In a cycle one module runs before
// the other has finished loading, so an export is undefined depending on who loads first. Move the
// shared part to a module both import, or, where an op must run the op registry that lists it, load
// the other side at call time with `await import()` and say why. Must be 0.
import { existsSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { files, text } from './lib';

const IMPORT =
	/^\s*(?:import|export)\s+(?!type\b)[^'";]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm;
const EXTS = ['', '.ts', '.svelte.ts', '.js', '.svelte', '/index.ts'];
/** The file a relative or $lib specifier names, or null for a package. */
const target = (from: string, spec: string) => {
	const base = spec.startsWith('.')
		? normalize(join(dirname(from), spec))
		: spec.startsWith('$lib')
			? `src/lib${spec.slice(4)}`
			: null;
	if (base === null) return null;
	const stem = base.replace(/\.js$/, '');
	return EXTS.map((e) => stem + e).find((p) => existsSync(p) && statSync(p).isFile()) ?? null;
};

const sources = files('api', 'src', 'scripts', 'mods').filter(
	(f) => /\.(ts|svelte|js|mjs)$/.test(f) && !f.endsWith('.test.ts') && !f.endsWith('.d.ts')
);
const edges = new Map<string, string[]>();
for (const f of sources) {
	const to = [...text(f).matchAll(IMPORT)].map((m) => target(f, m[1] ?? m[2]));
	edges.set(
		f,
		to.filter((t): t is string => t !== null)
	);
}

// Tarjan's strongly connected components: every component of more than one file is a cycle.
let next = 0;
const index = new Map<string, number>();
const low = new Map<string, number>();
const stack: string[] = [];
const onStack = new Set<string>();
const cycles: string[][] = [];
const connect = (v: string) => {
	index.set(v, next);
	low.set(v, next++);
	stack.push(v);
	onStack.add(v);
	for (const w of edges.get(v) ?? []) {
		if (!edges.has(w)) continue;
		if (!index.has(w)) {
			connect(w);
			low.set(v, Math.min(low.get(v)!, low.get(w)!));
		} else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
	}
	if (low.get(v) !== index.get(v)) return;
	const scc: string[] = [];
	let w: string;
	do {
		w = stack.pop()!;
		onStack.delete(w);
		scc.push(w);
	} while (w !== v);
	if (scc.length > 1) cycles.push(scc.sort());
};
for (const f of sources) if (!index.has(f)) connect(f);

for (const c of cycles)
	console.error(
		`${c[0]}: in an import cycle of ${c.length} files (${c.join(', ')}): move what they share to a module both import, or load one side at call time with await import() and say why.`
	);
console.log(cycles.reduce((n, c) => n + c.length, 0));
