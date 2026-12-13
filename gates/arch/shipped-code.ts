// I-185 (rules 40, 41, 44 and 45 of I-175): what we ship is typed, finished and real. Counts, in
// api, scripts, mods and src (tests aside):
// - the any type and double casts (x as unknown as T, x as any as T), which switch the checker off
//   (rule 40), in api, scripts and src: give the value its type, or parse it with a zod schema. The
//   approved exception is mods/: its host types ship with Claude Code, and no tsconfig here checks it;
// - @ts-ignore and @ts-nocheck, anywhere in the repository, tests included (rule 41): fix the type;
//   the one way to mark a type error on purpose is @ts-expect-error with its reason;
// - placeholders: TODO, FIXME, XXX or HACK, and code that says it is not implemented (rule 44):
//   finish it, or make it an intent and leave the code without the hole;
// - test data in shipped code: api, mods or src importing from test/, gates/ or e2e/, or a file named
//   mock, fake, fixture, stub or dummy among them (rule 45): test data lives under test/ and gates/.
// Must be 0.
import { files, text as read } from './lib';
import { dirname, join, normalize } from 'node:path';
import ts from 'typescript';

const seen = new Set<string>(); // one finding per line: (x as any) as T is one escape, not two
const report = (path: string, line: number, what: string) => {
	if (seen.has(`${path}:${line}`)) return;
	seen.add(`${path}:${line}`);
	console.error(`${path}:${line} ${what}`);
};

const SOURCE = /\.(ts|tsx|svelte)$/;
const TEST = /\.(test|spec)\.tsx?$/;
const IGNORE = /^\s*(\/\/|\/\*+|\*)\s*@ts-(ignore|nocheck)\b/; // only a comment that starts with it counts for tsc
const PLACEHOLDER = /\b(TODO|FIXME|XXX|HACK)\b|\b[Nn]ot (yet )?implemented\b|\b[Uu]nimplemented\b/;
const TEST_DATA_NAME = /(^|[-_.])(mocks?|fakes?|fixtures?|stubs?|dummy)([-_.]|$)/i;

/** The TypeScript of a file: the whole of a .ts, the <script> blocks of a .svelte (same lines). */
function scriptOf(path: string, text: string) {
	if (!path.endsWith('.svelte')) return text;
	return text.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)|[^\n]/g, (_m, open, body) =>
		open ? ' '.repeat(open.length) + body + ' '.repeat(9) : ' '
	);
}

/** True when a cast's operand is itself a cast to unknown or any: x as unknown as T. */
const doubleCast = (e: ts.Expression): boolean => {
	while (ts.isParenthesizedExpression(e)) e = e.expression;
	return (
		(ts.isAsExpression(e) || ts.isTypeAssertionExpression(e)) &&
		(e.type.kind === ts.SyntaxKind.UnknownKeyword || e.type.kind === ts.SyntaxKind.AnyKeyword)
	);
};

function typeEscapes(path: string, text: string) {
	const kind = path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
	const sf = ts.createSourceFile(path, scriptOf(path, text), ts.ScriptTarget.Latest, true, kind);
	const at = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
	const visit = (n: ts.Node): void => {
		if (n.kind === ts.SyntaxKind.AnyKeyword)
			report(
				path,
				at(n),
				'uses the any type: give the value its type, or parse it with a zod schema (rule 40, I-175).'
			);
		else if ((ts.isAsExpression(n) || ts.isTypeAssertionExpression(n)) && doubleCast(n.expression))
			report(
				path,
				at(n),
				'casts through unknown: give the value its type, or parse it with a zod schema (rule 40, I-175).'
			);
		ts.forEachChild(n, visit);
	};
	visit(sf);
}

/** Where a relative import of a shipped file lands, if it lands in test/, gates/ or e2e/. */
const TEST_DIRS = /^(test|gates|e2e)\//;
const IMPORT = /\b(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g;

for (const f of files('api', 'scripts', 'mods', 'src', 'gates', 'test', 'e2e', 'db')) {
	const path = f.replaceAll('\\', '/');
	if (!SOURCE.test(path)) continue;
	const text = read(f);
	const lines = text.split('\n');
	lines.forEach((line, i) => {
		if (IGNORE.test(line))
			report(
				path,
				i + 1,
				'switches the type checker off: fix the type, or write @ts-expect-error with its reason (rule 41, I-175).'
			);
	});
	const shipped = /^(api|scripts|mods|src)\//.test(path) && !TEST.test(path);
	if (!shipped) continue;
	// The mod's host API (claude-code) ships with Claude Code, not with this repository, and no
	// tsconfig here checks mods: its edges are typed by hand, so rule 40 starts inside api, scripts, src.
	if (!path.startsWith('mods/')) typeEscapes(path, text);
	lines.forEach((line, i) => {
		if (PLACEHOLDER.test(line))
			report(
				path,
				i + 1,
				'holds a placeholder: finish it, or make it an intent and ship the code without the hole (rule 44, I-175).'
			);
	});
	if (path.startsWith('scripts/')) continue; // tools that calibrate the test sets may read them
	const base = path.slice(path.lastIndexOf('/') + 1).replace(SOURCE, '');
	if (TEST_DATA_NAME.test(base))
		report(path, 1, 'is test data in shipped code: move it under test/ (rule 45, I-175).');
	for (const m of text.matchAll(IMPORT)) {
		const target = normalize(join(dirname(path), m[1])).replaceAll('\\', '/');
		if (!TEST_DIRS.test(target)) continue;
		const line = text.slice(0, m.index).split('\n').length;
		report(
			path,
			line,
			`imports ${m[1]} from the tests into shipped code: move what it needs into api or src (rule 45, I-175).`
		);
	}
}
console.log(seen.size);
