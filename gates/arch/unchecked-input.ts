// I-178 (rule 17 of I-175), read from the code by I-483: what comes from outside is checked against a
// schema before it is used. Every op's input is a zod schema that runOp parses (the op doors:
// /api/op, /api/stream, /ci, the MCP and avenMAIA's execute). Counts, in api, the places that take
// outside data past that door unchecked:
//   - JSON.parse(...), under any name (const { parse } = JSON), cast with `as SomeType` or
//     <SomeType>, awaited or not (a cast checks nothing; `as unknown` is fine, it forces a check);
//   - a request body (.json() or .parseBody() of req, under any name or by ['json']) handed to
//     anything but runOp, sseOp or runCiOp (as an argument or inside one), unless a failed read answers null (.catch(() => null)),
//     which the caller then parses.
// A line break, a comment or a string never hides or fakes one. Parse it with a zod schema
// (Schema.parse / safeParse) instead. 7 on 2026-12-09; locked at 0 by I-244.
import ts from 'typescript';
import { files, report } from './lib';
import { bare, each, origins, type Parsed, parse } from './parse';

const DOORS = new Set(['runOp', 'sseOp', 'runCiOp']);
const BODY = new Set(['json', 'parseBody']);

/** The last name of a member, by dot or by a literal key. */
const key = (e: ts.Expression) =>
	ts.isPropertyAccessExpression(e)
		? e.name.text
		: ts.isElementAccessExpression(e) && ts.isStringLiteralLike(bare(e.argumentExpression))
			? (bare(e.argumentExpression) as ts.StringLiteralLike).text
			: undefined;

/** The names a value goes by: an identifier's own, its member's, and what it was made from here. */
const names = (p: Parsed, e: ts.Expression, seen = new Set<string>()): string[] => {
	const b = bare(e);
	const k = key(b);
	if (k !== undefined) return [k];
	if (!ts.isIdentifier(b) || seen.has(b.text)) return [];
	seen.add(b.text);
	const out = [b.text];
	each(p, (n) => {
		if (!ts.isVariableDeclaration(n) && !ts.isBindingElement(n)) return;
		if (!ts.isIdentifier(n.name) || n.name.text !== b.text) return;
		if (ts.isBindingElement(n)) {
			const from = n.propertyName;
			if (from && (ts.isIdentifier(from) || ts.isStringLiteralLike(from))) out.push(from.text);
		} else if (n.initializer) out.push(...names(p, n.initializer, seen));
	});
	return out;
};

/** True when a handler only answers null. */
const answersNull = (h: ts.Expression | undefined) => {
	const f = h && bare(h);
	return (
		!!f &&
		(ts.isArrowFunction(f) || ts.isFunctionExpression(f)) &&
		!ts.isBlock(f.body) &&
		bare(f.body).kind === ts.SyntaxKind.NullKeyword
	);
};

/** True when a body read reaches an op door (as an argument, or inside one), or a failed read
 * answers null. Only expressions are climbed: a statement or a function ends the search. */
const checked = (p: Parsed, read: ts.Expression) => {
	for (let c: ts.Node = read; ; c = c.parent) {
		const up = c.parent;
		if (!up || ts.isStatement(up) || ts.isFunctionLike(up) || ts.isSourceFile(up)) return false;
		if (ts.isPropertyAccessExpression(up) && up.expression === c && up.name.text === 'catch') {
			const call = up.parent;
			if (ts.isCallExpression(call) && answersNull(call.arguments[0])) return true;
		}
		if (
			ts.isCallExpression(up) &&
			up.arguments.includes(c as ts.Expression) &&
			names(p, up.expression).some((n) => DOORS.has(n))
		)
			return true;
	}
};

const found: string[] = [];
for (const path of files('api')) {
	if (!path.endsWith('.ts') || path.endsWith('.test.ts')) continue;
	const p = parse(path);
	const hit = (n: ts.Node, what: string) =>
		found.push(
			`${path}:${p.line(n)} ${what} without a schema: parse it with a zod schema (safeParse) first (rule 17, I-175).`
		);
	each(p, (n) => {
		if (ts.isAsExpression(n) || ts.isTypeAssertionExpression(n)) {
			let inner = bare(n.expression);
			while (ts.isAwaitExpression(inner)) inner = bare(inner.expression);
			if (n.type.kind === ts.SyntaxKind.UnknownKeyword || !ts.isCallExpression(inner)) return;
			if (origins(p, inner.expression).includes('JSON.parse')) hit(n, 'casts parsed JSON');
		} else if (ts.isCallExpression(n)) {
			const callee = bare(n.expression);
			const k = key(callee);
			if (!k || !BODY.has(k)) return;
			const on = (callee as ts.PropertyAccessExpression | ts.ElementAccessExpression).expression;
			if (names(p, on).includes('req') && !checked(p, n)) hit(n, 'uses a request body');
		}
	});
}
report(found);
