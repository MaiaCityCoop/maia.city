// I-178 (rule 19 of I-175), read from the code by I-483: values never enter SQL as text. Counts,
// in api, scripts, mods, db and src (tests left out), every value put into SQL text:
//   - a ${...} hole of a SQL template: one tagged sql`...`, one handed to a call named query, sql
//     or exec (under any name: const { query: run } = db, db['query'], db.query.bind(db)), directly
//     or by a local name, or one that starts like a statement (in any case);
//   - a + of a statement-like string and a value.
// A hole is a constant fragment when its expression is rooted in a SCREAMING_CASE name: a
// fragment, a table of fragments or a fragment builder, such as COLUMNS, FILTER[f] or
// NEWEST_PASS('g.id'); a parameter of such a builder
// in the template that is its whole body; or a choice between literal
// texts (lock ? ' FOR UPDATE' : ''). Everything else is a value and goes in as a $n parameter. Comments and
// strings never count. Must be 0.
import ts from 'typescript';
import { files, report } from './lib';
import { bare, each, type Parsed, parse } from './parse';

const STATEMENT =
	/^\s*\(?\s*(SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|WITH\s+\w+\s+AS)\b/i;
const RUNS = new Set(['query', 'sql', 'exec']);
const CONSTANT = /^[A-Z][A-Z0-9_]*$/;

/** The declarations of a name in this file (every one: more findings, never fewer). */
const declared = (p: Parsed, name: string) => {
	const out: ts.Node[] = [];
	each(p, (n) => {
		if ((ts.isVariableDeclaration(n) || ts.isBindingElement(n)) && ts.isIdentifier(n.name))
			if (n.name.text === name) out.push(n);
	});
	return out;
};

/** The names a callee goes by: its last member, through local aliases and .bind(). */
const names = (p: Parsed, e: ts.Expression, seen = new Set<string>()): string[] => {
	const b = bare(e);
	if (ts.isPropertyAccessExpression(b)) return [b.name.text];
	if (ts.isElementAccessExpression(b) && ts.isStringLiteralLike(bare(b.argumentExpression)))
		return [(bare(b.argumentExpression) as ts.StringLiteralLike).text];
	if (ts.isCallExpression(b) && ts.isPropertyAccessExpression(b.expression))
		return b.expression.name.text === 'bind' ? names(p, b.expression.expression, seen) : [];
	if (!ts.isIdentifier(b) || seen.has(b.text)) return [];
	seen.add(b.text);
	const out = [b.text];
	for (const d of declared(p, b.text)) {
		if (ts.isBindingElement(d)) {
			const key = d.propertyName ?? d.name;
			if (ts.isIdentifier(key) || ts.isStringLiteralLike(key)) out.push(key.text);
		} else if (ts.isVariableDeclaration(d) && d.initializer)
			out.push(...names(p, d.initializer, seen));
	}
	return out;
};

/** True when an expression is rooted in a SCREAMING_CASE name, or picks between literal texts. */
const constant = (e: ts.Expression, params = new Set<string>()): boolean => {
	const b = bare(e);
	if (ts.isStringLiteralLike(b)) return true;
	if (ts.isConditionalExpression(b))
		return constant(b.whenTrue, params) && constant(b.whenFalse, params);
	if (ts.isIdentifier(b)) return CONSTANT.test(b.text) || params.has(b.text);
	if (ts.isPropertyAccessExpression(b) || ts.isElementAccessExpression(b))
		return constant(b.expression);
	if (ts.isCallExpression(b)) return constant(b.expression);
	return false;
};

/** The parameters of a fragment builder whose body is this template itself
 * (const NAME = (c) => `...${c}...`): fragments, which the builder's callers answer for. */
const builderParams = (t: ts.Node): Set<string> => {
	let c = t;
	while (ts.isParenthesizedExpression(c.parent)) c = c.parent;
	const f = c.parent;
	if (!ts.isArrowFunction(f) || f.body !== c || !ts.isVariableDeclaration(f.parent))
		return new Set();
	const name = f.parent.name;
	if (!ts.isIdentifier(name) || !CONSTANT.test(name.text)) return new Set();
	return new Set(f.parameters.flatMap((q) => (ts.isIdentifier(q.name) ? [q.name.text] : [])));
};

/** The call an expression is handed to as an argument, through parentheses. */
const callOf = (n: ts.Node): ts.CallExpression | undefined => {
	let c = n;
	while (ts.isParenthesizedExpression(c.parent) || ts.isAsExpression(c.parent)) c = c.parent;
	const up = c.parent;
	return ts.isCallExpression(up) && up.arguments.includes(c as ts.Expression) ? up : undefined;
};
const runs = (p: Parsed, call: ts.CallExpression | undefined) =>
	!!call && names(p, call.expression).some((n) => RUNS.has(n));

/** The text of a string or template head, for the statement test. */
const head = (e: ts.Expression) => {
	const b = bare(e);
	if (ts.isStringLiteralLike(b)) return b.text;
	if (ts.isTemplateExpression(b)) return b.head.text;
	return undefined;
};

const found: string[] = [];
for (const path of files('api', 'scripts', 'mods', 'db', 'src')) {
	if (!/\.(ts|svelte)$/.test(path) || path.endsWith('.test.ts')) continue;
	const p = parse(path);
	const hit = (n: ts.Node, what: string) =>
		found.push(
			`${path}:${p.line(n)} SQL interpolates \${${what}}: pass the value as a $n parameter, or name a constant SQL fragment in SCREAMING_CASE (rule 19, I-175).`
		);
	const holes = (t: ts.TemplateExpression) => {
		const params = builderParams(t);
		for (const s of t.templateSpans)
			if (!constant(s.expression, params)) hit(t, s.expression.getText(p.sf));
	};
	/** A local name handed to a query: the template it was made from. */
	const handed = (e: ts.Expression) => {
		const b = bare(e);
		if (!ts.isIdentifier(b)) return;
		for (const d of declared(p, b.text))
			if (
				ts.isVariableDeclaration(d) &&
				d.initializer &&
				ts.isTemplateExpression(bare(d.initializer))
			)
				holes(bare(d.initializer) as ts.TemplateExpression);
	};
	each(p, (n) => {
		if (ts.isTemplateExpression(n)) {
			const up = n.parent;
			const tagged = ts.isTaggedTemplateExpression(up) && names(p, up.tag).some((x) => x === 'sql');
			if (tagged || STATEMENT.test(n.head.text) || runs(p, callOf(n))) holes(n);
		} else if (ts.isCallExpression(n) && runs(p, n)) {
			for (const a of n.arguments) handed(a);
		} else if (
			ts.isBinaryExpression(n) &&
			n.operatorToken.kind === ts.SyntaxKind.PlusToken &&
			!(ts.isBinaryExpression(n.parent) && n.parent.operatorToken.kind === ts.SyntaxKind.PlusToken)
		) {
			const parts: ts.Expression[] = [];
			const flat = (e: ts.Expression): void => {
				const b = bare(e);
				if (ts.isBinaryExpression(b) && b.operatorToken.kind === ts.SyntaxKind.PlusToken) {
					flat(b.left);
					flat(b.right);
				} else parts.push(b);
			};
			flat(n);
			const sql = STATEMENT.test(head(parts[0]!) ?? '') || runs(p, callOf(n));
			if (!sql) return;
			for (const part of parts)
				if (!ts.isStringLiteralLike(part) && !ts.isTemplateExpression(part) && !constant(part))
					hit(part, part.getText(p.sf));
		}
	});
}
report(found);
