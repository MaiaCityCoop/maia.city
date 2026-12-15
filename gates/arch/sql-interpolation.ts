// I-178 (rule 19 of I-175), read from the code by I-483: values never enter SQL as text. Counts,
// in api, scripts, mods, db and src (tests left out), every value put into SQL text:
//   - a ${...} hole of a SQL template: one tagged sql`...`, one handed to a call named query, sql
//     or exec (under any name: const { query: run } = db, db['query'], db.query.bind(db),
//     db.query.call(db, ...)), directly or by a local name, or one that starts like a statement;
//   - a + of a statement-like string, or of anything handed to such a call, and a value.
// A hole is a constant fragment when its expression is rooted in a SCREAMING_CASE name: a
// fragment, a table of fragments or a fragment builder, such as COLUMNS, FILTER[f] or
// NEWEST_PASS('g.id'). In a + a literal text, or a choice between literal texts
// (lock ? ' FOR UPDATE' : ''), is text too. Everything else is a value and goes in as a $n
// parameter. Comments and strings never count. Must be 0.
import ts from 'typescript';
import { files, report } from './lib';
import { bare, each, type Parsed, parse } from './parse';

const STATEMENT =
	/^\s*\(?\s*(SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|WITH\s+\w+\s+AS)\b/;
const RUNS = new Set(['query', 'sql', 'exec']);
const CONSTANT = /^[A-Z][A-Z0-9_]*$/;

/** The declarations of a name in this file (every one: more findings, never fewer). */
const table = new WeakMap<Parsed, Map<string, ts.Node[]>>();
const declared = (p: Parsed, name: string) => {
	let byName = table.get(p);
	if (!byName) {
		const m = new Map<string, ts.Node[]>();
		each(p, (n) => {
			if ((ts.isVariableDeclaration(n) || ts.isBindingElement(n)) && ts.isIdentifier(n.name))
				m.set(n.name.text, [...(m.get(n.name.text) ?? []), n]);
		});
		table.set(p, (byName = m));
	}
	return byName.get(name) ?? [];
};

/** The names a callee goes by: its last member, through local aliases and .bind(). */
const names = (p: Parsed, e: ts.Expression, seen = new Set<string>()): string[] => {
	const b = bare(e);
	if (ts.isPropertyAccessExpression(b) && ['call', 'apply'].includes(b.name.text))
		return names(p, b.expression, seen);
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

/** True when an expression is rooted in a SCREAMING_CASE name. */
const constant = (e: ts.Expression): boolean => {
	const b = bare(e);
	if (ts.isIdentifier(b)) return CONSTANT.test(b.text);
	if (ts.isPropertyAccessExpression(b) || ts.isElementAccessExpression(b))
		return constant(b.expression);
	if (ts.isCallExpression(b)) return constant(b.expression);
	return false;
};

/** A text known before run time: a literal, or a choice between such texts. */
const literal = (e: ts.Expression): boolean => {
	const b = bare(e);
	if (ts.isStringLiteralLike(b)) return true;
	return ts.isConditionalExpression(b) && literal(b.whenTrue) && literal(b.whenFalse);
};

/**
 * The outermost expression a value flows into unchanged as text: up through parentheses, any cast
 * (as, satisfies, <T>, !), await, a branch of a conditional, either side of a +, || or ??, the
 * right of && or a comma and a method called on it (`...`.trim()).
 */
const climb = (n: ts.Node): ts.Node => {
	let c = n;
	for (;;) {
		const up = c.parent;
		if (
			ts.isParenthesizedExpression(up) ||
			ts.isAsExpression(up) ||
			ts.isSatisfiesExpression(up) ||
			ts.isTypeAssertionExpression(up) ||
			ts.isNonNullExpression(up) ||
			(ts.isConditionalExpression(up) && c !== up.condition) ||
			ts.isAwaitExpression(up) ||
			(ts.isBinaryExpression(up) &&
				(up.operatorToken.kind === ts.SyntaxKind.PlusToken ||
					up.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
					up.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)) ||
			(ts.isBinaryExpression(up) &&
				up.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken &&
				c === up.right) ||
			(ts.isBinaryExpression(up) &&
				up.operatorToken.kind === ts.SyntaxKind.CommaToken &&
				c === up.right)
		)
			c = up;
		else if (
			ts.isPropertyAccessExpression(up) &&
			c === up.expression &&
			ts.isCallExpression(up.parent) &&
			up.parent.expression === up
		)
			c = up.parent;
		else return c;
	}
};

/** The call an expression is handed to as an argument, through everything `climb` passes. */
const callOf = (n: ts.Node): ts.CallExpression | undefined => {
	const c = climb(n);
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

/** The first part of the + chain an expression stands in, through parentheses and casts. */
const lead = (n: ts.Expression): ts.Expression | undefined => {
	let c: ts.Expression = n;
	let top: ts.Expression | undefined;
	for (;;) {
		const up = c.parent;
		if (ts.isBinaryExpression(up) && up.operatorToken.kind === ts.SyntaxKind.PlusToken) top = up;
		else if (!ts.isExpression(up) || bare(up) !== bare(c)) break;
		c = up;
	}
	let e = top;
	while (e) {
		const b = bare(e);
		if (!(ts.isBinaryExpression(b) && b.operatorToken.kind === ts.SyntaxKind.PlusToken)) return b;
		e = b.left;
	}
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
	const checked = new Set<ts.Node>();
	const holes = (t: ts.TemplateExpression) => {
		if (checked.has(t)) return;
		checked.add(t);
		for (const s of t.templateSpans)
			if (!constant(s.expression)) hit(t, s.expression.getText(p.sf));
	};
	/** Calls `visit` on every node inside `root` whose value flows unchanged into it (`climb`). */
	const flowing = (root: ts.Node, visit: (n: ts.Node) => void) => {
		const walk = (n: ts.Node): void => {
			if (climb(n) === root) visit(n);
			ts.forEachChild(n, walk);
		};
		walk(root);
	};
	/**
	 * A local name handed to a query, and every name it was made from in turn: each template that
	 * flows unchanged into one of their values is checked for holes. A name is followed once per
	 * file: its templates are checked the first time, so a second query adds nothing.
	 */
	const followed = new Set<string>();
	const handed = (arg: ts.Expression, seen = followed) =>
		flowing(arg, (n) => {
			if (!ts.isIdentifier(n) || seen.has(n.text)) return;
			seen.add(n.text);
			for (const d of declared(p, n.text)) {
				if (!ts.isVariableDeclaration(d) || !d.initializer) continue;
				flowing(d.initializer, (m) => {
					if (ts.isTemplateExpression(m)) holes(m);
				});
				handed(d.initializer, seen);
			}
		});
	each(p, (n) => {
		if (ts.isTemplateExpression(n)) {
			const up = n.parent;
			const tagged = ts.isTaggedTemplateExpression(up) && names(p, up.tag).some((x) => x === 'sql');
			const first = lead(n);
			const led = !!first && first !== n && STATEMENT.test(head(first) ?? '');
			if (tagged || led || STATEMENT.test(n.head.text) || runs(p, callOf(n))) holes(n);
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
				if (!literal(part) && !ts.isTemplateExpression(part) && !constant(part))
					hit(part, part.getText(p.sf));
		}
	});
}
report(found);
