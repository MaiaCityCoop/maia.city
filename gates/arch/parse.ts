// The one way a security measure in gates/arch reads code instead of text. A file is parsed
// with the TypeScript compiler (a .svelte file by its <script> blocks, lines kept), so a comment,
// a string or a line break never hides or fakes a finding. origins() answers what an expression
// really names, through the dodges a text match misses:
//   - a global reached through globalThis, window, self or global, by dot or by ['key'];
//   - parentheses, a comma expression ((0, eval)), `as`, `!` and `satisfies`;
//   - a local alias (const e = eval), a destructured one (const { env } = process), however often
//     it is passed on;
//   - an import under any name (named, renamed, default, namespace, require(), import()), and the
//     re-exports of this repository's own modules (export { x as y } from './z', export *).
// An origin is a global's path ('eval', 'process.env', 'fetch') or a module's export ('vm#*' for
// the whole module, 'pg#Pool', 'api/config#readEnv' for a repository file, without extension).
// A name declared more than once in a file answers every declaration's origin: a measure counts
// too much rather than too little. Not a gate by itself; test/parse-helper.test.ts proves it.
import { existsSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import ts from 'typescript';
import { text } from './lib';

/** The compiler this helper parses with, for a script outside the repository (a measure's test). */
export { ts };

/** The names the global object goes by. */
const GLOBAL = new Set(['globalThis', 'window', 'self', 'global']);

/** A .svelte file's script blocks in place, everything else blanked (newlines kept). */
const scripts = (src: string) => {
	const out = src.replace(/[^\n]/g, ' ').split('');
	for (const m of src.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
		const start = m.index + m[0].indexOf('>') + 1;
		for (let i = 0; i < m[1]!.length; i++) out[start + i] = m[1]![i]!;
	}
	return out.join('');
};

export type Parsed = {
	path: string;
	sf: ts.SourceFile;
	/** The 1-based line a node starts on. */
	line: (n: ts.Node) => number;
};

const parsed = new Map<string, Parsed>();
/** A file parsed once. Its text is '' when this checkout does not have it. */
export const parse = (path: string): Parsed => {
	let p = parsed.get(path);
	if (!p) {
		const svelte = path.endsWith('.svelte');
		const src = svelte ? scripts(text(path)) : text(path);
		const kind = /\.[mc]?jsx?$/.test(path)
			? ts.ScriptKind.JS
			: path.endsWith('x')
				? ts.ScriptKind.TSX
				: ts.ScriptKind.TS;
		const sf = ts.createSourceFile(path, src, ts.ScriptTarget.Latest, true, kind);
		p = { path, sf, line: (n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1 };
		parsed.set(path, p);
	}
	return p;
};

const EXT = ['', '.ts', '.js', '.svelte', '.svelte.ts', '/index.ts', '/index.js'];
/** An import's module: a repository file without extension, or the package ('node:' dropped). */
export const moduleOf = (from: string, spec: string) => {
	if (!spec.startsWith('.') && !spec.startsWith('$lib')) return spec.replace(/^node:/, '');
	const base = spec.startsWith('$lib')
		? normalize(`src/lib${spec.slice(4)}`)
		: normalize(join(dirname(from), spec));
	const hit = EXT.map((e) => base + e).find((f) => existsSync(f) && /\.\w+$/.test(f));
	return (hit ?? base).replace(/(\.svelte)?\.(ts|js)$|\.svelte$/, '').replace(/\/index$/, '');
};

/** The file a module names in this checkout, or undefined for a package. */
const fileOf = (mod: string) =>
	EXT.map((e) => mod + e).find((f) => /\.\w+$/.test(f) && existsSync(f));

/** The expression under parentheses, casts and a comma expression's last value. */
export const bare = (e: ts.Expression): ts.Expression => {
	for (;;) {
		if (
			ts.isParenthesizedExpression(e) ||
			ts.isAsExpression(e) ||
			ts.isNonNullExpression(e) ||
			ts.isSatisfiesExpression(e) ||
			ts.isTypeAssertionExpression(e)
		)
			e = e.expression;
		else if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.CommaToken)
			e = e.right;
		else return e;
	}
};

/** The text of a property key that is known before run time. */
const keyOf = (n: ts.Node | undefined): string | undefined =>
	n &&
	(ts.isIdentifier(n) ||
		ts.isPrivateIdentifier(n) ||
		ts.isStringLiteralLike(n) ||
		ts.isNumericLiteral(n))
		? n.text
		: undefined;

/** A declaration's value: its origins, or null when it is not known before run time. */
type Binding = (() => string[]) | null;

/** True for a node that opens a scope. */
const opens = (n: ts.Node) =>
	ts.isSourceFile(n) ||
	ts.isBlock(n) ||
	ts.isModuleBlock(n) ||
	ts.isCaseBlock(n) ||
	ts.isCatchClause(n) ||
	ts.isForStatement(n) ||
	ts.isForInStatement(n) ||
	ts.isForOfStatement(n) ||
	ts.isClassLike(n) ||
	ts.isFunctionLike(n);

/** The scope a node sits in (itself excluded). */
const scopeOf = (n: ts.Node): ts.Node => {
	let up = n.parent;
	while (up && !opens(up)) up = up.parent;
	return up ?? n.getSourceFile();
};

/** A file's bindings, by scope and name. A var is kept in its block: a use outside it reads the
 * outer name, which answers more origins, never fewer. */
const scopes = new Map<string, Map<ts.Node, Map<string, Binding[]>>>();
const bindingsOf = (p: Parsed) => {
	let m = scopes.get(p.path);
	if (m) return m;
	const all = new Map<ts.Node, Map<string, Binding[]>>();
	m = all;
	scopes.set(p.path, all);
	const add = (scope: ts.Node, name: string, b: Binding) => {
		let s = all.get(scope);
		if (!s) all.set(scope, (s = new Map()));
		const l = s.get(name);
		if (l) l.push(b);
		else s.set(name, [b]);
	};
	const bind = (scope: ts.Node, name: ts.BindingName, of: Binding) => {
		if (ts.isIdentifier(name)) return add(scope, name.text, of);
		for (const el of name.elements) {
			if (ts.isOmittedExpression(el)) continue;
			const key = ts.isObjectBindingPattern(name)
				? keyOf(el.propertyName ?? (ts.isIdentifier(el.name) ? el.name : undefined))
				: undefined;
			const inner = of && !el.dotDotDotToken ? () => of().map((o) => `${o}.${key ?? '*'}`) : null;
			bind(scope, el.name, inner);
		}
	};
	const visit = (n: ts.Node): void => {
		if (ts.isVariableDeclaration(n) && !ts.isCatchClause(n.parent)) {
			const init = n.initializer;
			bind(scopeOf(n), n.name, init ? () => origins(p, init) : null);
		} else if (ts.isParameter(n)) {
			bind(n.parent, n.name, null);
		} else if (ts.isCatchClause(n) && n.variableDeclaration) {
			bind(n, n.variableDeclaration.name, null);
		} else if ((ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n)) && n.name) {
			add(scopeOf(n), n.name.text, null);
		} else if ((ts.isFunctionExpression(n) || ts.isClassExpression(n)) && n.name) {
			add(n, n.name.text, null);
		} else if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
			const mod = moduleOf(p.path, n.moduleSpecifier.text);
			const c = n.importClause;
			if (c?.name) add(p.sf, c.name.text, () => [resolve(`${mod}#default`)]);
			const nb = c?.namedBindings;
			if (nb && ts.isNamespaceImport(nb)) add(p.sf, nb.name.text, () => [`${mod}#*`]);
			else if (nb)
				for (const s of nb.elements) {
					const from = (s.propertyName ?? s.name).text;
					add(p.sf, s.name.text, () => [resolve(`${mod}#${from}`)]);
				}
		} else if (ts.isImportEqualsDeclaration(n)) {
			const r = n.moduleReference;
			if (ts.isExternalModuleReference(r) && ts.isStringLiteral(r.expression)) {
				const mod = moduleOf(p.path, r.expression.text);
				add(p.sf, n.name.text, () => [`${mod}#*`]);
			} else add(scopeOf(n), n.name.text, null);
		} else if (ts.isEnumDeclaration(n) || ts.isModuleDeclaration(n)) {
			if (ts.isIdentifier(n.name)) add(scopeOf(n), n.name.text, null);
		}
		ts.forEachChild(n, visit);
	};
	visit(p.sf);
	return all;
};

/** A module export followed through this repository's re-exports to where it is made. */
const resolving = new Set<string>();
export const resolve = (origin: string): string => {
	const [mod, name] = origin.split('#') as [string, string];
	const file = fileOf(mod);
	if (!file || name === '*' || resolving.has(origin)) return origin;
	resolving.add(origin);
	try {
		const p = parse(file);
		for (const st of p.sf.statements) {
			if (!ts.isExportDeclaration(st)) continue;
			const from =
				st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)
					? moduleOf(file, st.moduleSpecifier.text)
					: undefined;
			if (!st.exportClause && from) {
				const via = resolve(`${from}#${name}`);
				if (via !== `${from}#${name}` || exportsName(from, name)) return via;
			} else if (st.exportClause && ts.isNamedExports(st.exportClause)) {
				for (const s of st.exportClause.elements) {
					if (s.name.text !== name) continue;
					const local = (s.propertyName ?? s.name).text;
					if (from) return resolve(`${from}#${local}`);
					const o = named(p, local, p.sf);
					if (o.length === 1 && o[0]!.includes('#')) return o[0]!;
				}
			}
		}
		// export const name = otherName: an alias of an import
		for (const st of p.sf.statements)
			if (
				ts.isVariableStatement(st) &&
				st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
			)
				for (const d of st.declarationList.declarations)
					if (ts.isIdentifier(d.name) && d.name.text === name && d.initializer) {
						const o = origins(p, d.initializer);
						if (o.length === 1 && o[0]!.includes('#')) return o[0]!;
					}
		return origin;
	} finally {
		resolving.delete(origin);
	}
};

/** True when a repository module declares this export itself. */
const exportsName = (mod: string, name: string) => {
	const file = fileOf(mod);
	if (!file) return false;
	const p = parse(file);
	return !!bindingsOf(p).get(p.sf)?.has(name);
};

const seen = new Set<string>();
/** The origins a name has where it is used: the nearest scope's declarations, a global's own
 * name when no scope declares it. */
const named = (p: Parsed, name: string, at: ts.Node): string[] => {
	const all = bindingsOf(p);
	let decl: Binding[] | undefined;
	for (let s: ts.Node | undefined = at; s && !decl; s = s.parent)
		if (opens(s)) decl = all.get(s)?.get(name);
	if (!decl) return [name];
	const key = `${p.path}\0${name}\0${at.pos}`;
	if (seen.has(key)) return [];
	seen.add(key);
	try {
		return decl.flatMap((b) => (b ? b() : []));
	} finally {
		seen.delete(key);
	}
};

/** What an expression names: global paths and module exports, [] when it is a computed value. */
export const origins = (p: Parsed, expr: ts.Expression): string[] => {
	const e = bare(expr);
	const member = (base: string[], key: string | undefined) =>
		base.map((o) => {
			const k = key ?? '*';
			if (GLOBAL.has(o)) return k;
			if (o.endsWith('#*')) return resolve(`${o.slice(0, -1)}${k}`);
			if (o.endsWith('#default') && !fileOf(o.split('#')[0]!)) return `${o.split('#')[0]}#${k}`;
			return `${o}.${k}`;
		});
	if (ts.isIdentifier(e)) return named(p, e.text, e);
	if (e.kind === ts.SyntaxKind.ThisKeyword) return [];
	if (ts.isPropertyAccessExpression(e)) return member(origins(p, e.expression), e.name.text);
	if (ts.isElementAccessExpression(e)) {
		const arg = bare(e.argumentExpression);
		return member(origins(p, e.expression), keyOf(arg));
	}
	if (ts.isCallExpression(e)) {
		const callee = bare(e.expression);
		const spec = e.arguments[0] && bare(e.arguments[0]);
		const mod = spec && ts.isStringLiteralLike(spec) ? spec.text : undefined;
		if (
			mod &&
			(callee.kind === ts.SyntaxKind.ImportKeyword || origins(p, callee).includes('require'))
		)
			return [`${moduleOf(p.path, mod)}#*`];
		return [];
	}
	if (ts.isAwaitExpression(e)) return origins(p, e.expression);
	if (ts.isConditionalExpression(e)) return [...origins(p, e.whenTrue), ...origins(p, e.whenFalse)];
	if (
		ts.isBinaryExpression(e) &&
		[
			ts.SyntaxKind.BarBarToken,
			ts.SyntaxKind.QuestionQuestionToken,
			ts.SyntaxKind.AmpersandAmpersandToken
		].includes(e.operatorToken.kind)
	)
		return [...origins(p, e.left), ...origins(p, e.right)];
	return [];
};

/** Every node of a file, outside type positions, depth first. */
export const each = (p: Parsed, fn: (n: ts.Node) => void) => {
	const visit = (n: ts.Node): void => {
		if (ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return;
		fn(n);
		ts.forEachChild(n, visit);
	};
	visit(p.sf);
};

/** True when an identifier is a use of a value, not a declared name, a key or a member's name. */
const nameOnly = (n: ts.Identifier) => {
	const up = n.parent;
	return (
		(ts.isPropertyAccessExpression(up) && up.name === n) ||
		(ts.isPropertyAssignment(up) && up.name === n) ||
		(ts.isBindingElement(up) && (up.propertyName === n || up.name === n)) ||
		(ts.isVariableDeclaration(up) && up.name === n) ||
		(ts.isParameter(up) && up.name === n) ||
		ts.isImportSpecifier(up) ||
		ts.isImportClause(up) ||
		ts.isNamespaceImport(up) ||
		ts.isExportSpecifier(up) ||
		ts.isImportEqualsDeclaration(up) ||
		((ts.isFunctionDeclaration(up) ||
			ts.isClassDeclaration(up) ||
			ts.isMethodDeclaration(up) ||
			ts.isPropertyDeclaration(up) ||
			ts.isFunctionExpression(up) ||
			ts.isGetAccessor(up) ||
			ts.isSetAccessor(up) ||
			ts.isPropertySignature(up) ||
			ts.isMethodSignature(up) ||
			ts.isEnumMember(up) ||
			ts.isLabeledStatement(up) ||
			ts.isBreakOrContinueStatement(up)) &&
			(up as { name?: ts.Node }).name === n) ||
		ts.isJsxAttribute(up)
	);
};

/** A value reference: an identifier or member chain, the outermost of its chain. */
export type Ref = { node: ts.Expression; origins: string[] };

/** Every value reference in a file with what it names. A chain a.b.c counts once, as a.b.c. */
export const refs = (p: Parsed): Ref[] => {
	const out: Ref[] = [];
	each(p, (n) => {
		const chain =
			(ts.isIdentifier(n) && !nameOnly(n)) ||
			ts.isPropertyAccessExpression(n) ||
			ts.isElementAccessExpression(n);
		if (!chain) return;
		const up = n.parent;
		const inner =
			(ts.isPropertyAccessExpression(up) && up.expression === n) ||
			(ts.isElementAccessExpression(up) && up.expression === n);
		if (inner) return;
		if (ts.isShorthandPropertyAssignment(up) && up.name === n) return;
		out.push({ node: n as ts.Expression, origins: origins(p, n as ts.Expression) });
	});
	return out;
};

/** Every module a file loads or re-exports: import, export … from, require(), import(). */
export const imports = (p: Parsed): { node: ts.Node; module: string }[] => {
	const out: { node: ts.Node; module: string }[] = [];
	each(p, (n) => {
		if (
			(ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) &&
			n.moduleSpecifier &&
			ts.isStringLiteral(n.moduleSpecifier)
		)
			out.push({ node: n, module: moduleOf(p.path, n.moduleSpecifier.text) });
		else if (
			ts.isImportEqualsDeclaration(n) &&
			ts.isExternalModuleReference(n.moduleReference) &&
			ts.isStringLiteral(n.moduleReference.expression)
		)
			out.push({ node: n, module: moduleOf(p.path, n.moduleReference.expression.text) });
		else if (ts.isCallExpression(n)) {
			const o = origins(p, n);
			if (o.length === 1 && o[0]!.endsWith('#*')) out.push({ node: n, module: o[0]!.slice(0, -2) });
		}
	});
	return out;
};
