// One path, no legacy. Counts what still runs beside the one path it duplicates:
// - op aliases: an op kept under an old name "for one release" (an alias is a second name for
//   the same op; agents read the one name from search);
// - test setters reached from production: a seam setter (an exported set*/use* function in api/)
//   called by non-test code in api, scripts, src or mods outside its own module. Tests install
//   fakes; production never swaps a port at runtime. api/local.ts is the PGlite boot (local dev,
//   cloud sessions, tests), not deployed: it is the one place that installs the local adapters.
// Each finding goes to stderr; prints the count. Must be 0.
import { code, files, lineOf, report, text } from './lib';

const findings: string[] = [];
const TEST = /(\.(test|spec)\.tsx?$)|(^|\/)(test|e2e|fakes?)\//;
const LOCAL_BOOT = 'api/local.ts';

const source = files('api', 'scripts', 'src', 'mods').filter(
	(f) => /\.(ts|svelte)$/.test(f) && !TEST.test(f)
);

for (const f of source) {
	const src = text(f);
	const at = lineOf(src);
	const lines = new Set(
		[...src.matchAll(/\bfor one release\b|\bOld name of\b/g)].map((m) => at(m.index))
	);
	for (const l of lines) findings.push(`${f}:${l} op alias kept for one release: delete it`);
}

const setters = new Map<string, string>();
for (const f of source.filter((p) => p.startsWith('api/')))
	for (const m of code(text(f)).matchAll(
		/export\s+(?:async\s+)?function\s+((?:set|use)[A-Z]\w*)\s*\(/g
	))
		setters.set(m[1]!, f);

if (setters.size) {
	const called = new RegExp(`\\b(${[...setters.keys()].join('|')})\\s*\\(`, 'g');
	for (const f of source) {
		if (f === LOCAL_BOOT) continue;
		const src = code(text(f));
		const at = lineOf(src);
		for (const m of src.matchAll(called)) {
			const name = m[1]!;
			if (setters.get(name) === f) continue;
			if (/function\s+$/.test(src.slice(Math.max(0, m.index - 20), m.index))) continue;
			findings.push(
				`${f}:${at(m.index)} calls the test setter ${name} (${setters.get(name)}): pass the port on the op context`
			);
		}
	}
}

report(findings);
