// G (I-172) Access is decided in one place: capabilities, denied unless granted (api/access).
// Counts access decisions made anywhere else under api/: each one is a rule that the single
// source of truth does not hold, and the place where "open by default" comes back.
//   - a principal's role compared in code: user.role, liveRole, op.role, role === 'admin';
//   - agent-or-person gating: a condition on user.agent;
//   - hand-written lists of op names (MAIA_OPS, CI_WORKFLOW_OPS, the billing runner's set);
//   - per-op exposure flags (mcp: false), which say who may see an op outside the grants;
//   - input-shape rules (I-176): a call's op compared to an op name or op family outside an op's own
//     code, the shape of api/maia-policy.ts's allowedShape, which let avenMAIA run intent.move
//     only to archived. Per-principal checks on an op's input are a second mechanism beside the
//     grants; what a principal may do is a capability, never a filter on the call.
// Seen 2026-12-09: five mechanisms side by side, 57 decisions. Must be 0 from the day it is active,
// not a ratchet: it lands with the change that moves every one of them into capabilities (I-173).
// I-176 (admin, 2026-12-09: "avenMAIA shouldn't have some exception/position") removed the last
// one, maia-policy.ts, and added the input-shape rules: 7 on main before, 0 after, and stays 0.
// I-483 reads the code instead of lines: a comparison either way round, switch/case, a member by
// ['key'], a destructured or renamed local (const { role: r } = user), new Set<string>([...]),
// a quoted key and a line break no longer hide a decision; a comment or a string never makes one.
import ts from 'typescript';
import { files, report } from './lib';
import { bare, each, origins, type Parsed, parse } from './parse';

const ROLES = new Set(['admin', 'traveler', 'citizen', 'ci']);
const PRINCIPALS = new Set(['user', 'op', 'now']);
const OP_NAME = /^[a-z-]+\.[a-z_.-]+$/;
const OP_FAMILY = /^[a-z-]+\./;
const EQUAL = new Set([
	ts.SyntaxKind.EqualsEqualsEqualsToken,
	ts.SyntaxKind.ExclamationEqualsEqualsToken,
	ts.SyntaxKind.EqualsEqualsToken,
	ts.SyntaxKind.ExclamationEqualsToken
]);
const LOGIC = new Set([
	ts.SyntaxKind.AmpersandAmpersandToken,
	ts.SyntaxKind.BarBarToken,
	ts.SyntaxKind.QuestionQuestionToken
]);

/** A member's name, by dot or by a literal key. */
const key = (e: ts.Node) =>
	ts.isPropertyAccessExpression(e)
		? e.name.text
		: ts.isElementAccessExpression(e) && ts.isStringLiteralLike(bare(e.argumentExpression))
			? (bare(e.argumentExpression) as ts.StringLiteralLike).text
			: undefined;

/** The paths a value was read from in this file: 'user.role' for user.role, user['role'], and a
 * local made from it (const r = user.role, const { role: r } = user). */
const paths = (p: Parsed, e: ts.Expression, seen = new Set<string>()): string[] => {
	const b = bare(e);
	if (ts.isPropertyAccessExpression(b) || ts.isElementAccessExpression(b)) {
		const k = key(b) ?? '*';
		const base = paths(p, b.expression, seen);
		return (base.length ? base : ['']).map((x) => `${x}.${k}`);
	}
	if (ts.isAwaitExpression(b)) return paths(p, b.expression, seen);
	// this, a call or any other computed root: unknown, but what is read off it still counts.
	if (!ts.isIdentifier(b)) return [''];
	if (seen.has(b.text)) return [b.text];
	seen.add(b.text);
	const out = [b.text];
	each(p, (n) => {
		if (!ts.isVariableDeclaration(n) && !ts.isBindingElement(n)) return;
		if (!ts.isIdentifier(n.name) || n.name.text !== b.text) return;
		if (ts.isVariableDeclaration(n)) {
			if (n.initializer) out.push(...paths(p, n.initializer, seen));
			return;
		}
		const from = n.propertyName ?? n.name;
		const decl = n.parent.parent;
		if (!(ts.isIdentifier(from) || ts.isStringLiteralLike(from))) return;
		const base =
			ts.isVariableDeclaration(decl) && decl.initializer ? paths(p, decl.initializer, seen) : [];
		out.push(...(base.length ? base.map((x) => `${x}.${from.text}`) : [from.text]));
	});
	return out;
};

const last = (path: string) => path.slice(path.lastIndexOf('.') + 1);
const owner = (path: string) => {
	const parts = path.split('.');
	return parts.length > 1 ? parts[parts.length - 2]! : undefined;
};
const text = (e: ts.Expression) => {
	const b = bare(e);
	return ts.isStringLiteralLike(b) ? b.text : undefined;
};

/** A role read off a principal, or a role-named value compared with a role. */
const role = (p: Parsed, e: ts.Expression, other?: string) =>
	paths(p, e).some((x) => {
		const k = last(x);
		if (k !== 'role' && k !== 'liveRole') return false;
		return PRINCIPALS.has(owner(x) ?? '') || (other !== undefined && ROLES.has(other));
	});
/** A call's op: a member named op (x.op, x['op'], const { op } = x), not a bare name op. */
const opOf = (p: Parsed, e: ts.Expression) =>
	paths(p, e).some((x) => last(x) === 'op' && x.includes('.'));
/** Any value named op, for op.startsWith('intent.'), which the line rule counted on a bare name. */
const anyOp = (p: Parsed, e: ts.Expression) => paths(p, e).some((x) => last(x) === 'op');

/** True when a value gates: it sits anywhere in an if/while/do/for test (passed to a call or
 * turned into a key there too), or is an operand of && || ??. A ?: outside a test that only picks
 * a label (const by = ctx.user.agent ? 'agent' : 'person') says who acted and decides nothing. */
const decides = (n: ts.Node) => {
	for (let c: ts.Node = n; ; c = c.parent) {
		const up = c.parent;
		if (!up || ts.isFunctionLike(up) || ts.isSourceFile(up)) return false;
		if (ts.isBinaryExpression(up) && LOGIC.has(up.operatorToken.kind)) return true;
		if (
			(ts.isIfStatement(up) || ts.isWhileStatement(up) || ts.isDoStatement(up)) &&
			up.expression === c
		)
			return true;
		if (ts.isForStatement(up) && up.condition === c) return true;
		if (ts.isStatement(up)) return false;
	}
};

const found: string[] = [];
for (const path of files('api')) {
	if (!path.endsWith('.ts') || path.startsWith('api/access/') || path.endsWith('.test.ts'))
		continue;
	const p = parse(path);
	const hit = (n: ts.Node, what: string) => found.push(`${path}:${p.line(n)} ${what}`);
	each(p, (n) => {
		if (ts.isBinaryExpression(n) && EQUAL.has(n.operatorToken.kind)) {
			const [l, r] = [n.left, n.right];
			const [lt, rt] = [text(l), text(r)];
			if (role(p, l, rt) || role(p, r, lt)) hit(n, 'role compared');
			else if ((rt && OP_NAME.test(rt) && opOf(p, l)) || (lt && OP_NAME.test(lt) && opOf(p, r)))
				hit(n, 'op input shaped');
			else if (
				(paths(p, l).some((x) => last(x) === 'mcp') &&
					bare(r).kind === ts.SyntaxKind.FalseKeyword) ||
				(paths(p, r).some((x) => last(x) === 'mcp') && bare(l).kind === ts.SyntaxKind.FalseKeyword)
			)
				hit(n, 'exposure flag');
		} else if (ts.isSwitchStatement(n)) {
			const cases = n.caseBlock.clauses.flatMap((c) =>
				ts.isCaseClause(c) && text(c.expression) !== undefined ? [text(c.expression)!] : []
			);
			if (cases.some((c) => role(p, n.expression, c))) hit(n, 'role compared');
			else if (cases.some((c) => OP_NAME.test(c)) && opOf(p, n.expression))
				hit(n, 'op input shaped');
		} else if (
			(ts.isIdentifier(n) || ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) &&
			!(ts.isPropertyAccessExpression(n.parent) && n.parent.expression === n) &&
			!(ts.isElementAccessExpression(n.parent) && n.parent.expression === n) &&
			paths(p, n as ts.Expression).some((x) => x.endsWith('user.agent')) &&
			decides(n)
		) {
			hit(n, 'agent gated');
		} else if (ts.isNewExpression(n) && origins(p, n.expression).includes('Set')) {
			const list = n.arguments?.[0] && bare(n.arguments[0]);
			if (list && ts.isArrayLiteralExpression(list))
				if (OP_NAME.test(text(list.elements[0] ?? list) ?? '')) hit(n, 'op names listed');
		} else if (ts.isPropertyAssignment(n)) {
			const name = ts.isComputedPropertyName(n.name) ? bare(n.name.expression) : n.name;
			const k = ts.isIdentifier(name) || ts.isStringLiteralLike(name) ? name.text : undefined;
			if (k === 'mcp' && bare(n.initializer).kind === ts.SyntaxKind.FalseKeyword)
				hit(n, 'exposure flag');
		} else if (ts.isCallExpression(n) && key(bare(n.expression)) === 'startsWith') {
			const on = (bare(n.expression) as ts.PropertyAccessExpression).expression;
			const arg = n.arguments[0] && text(n.arguments[0]);
			if (arg && OP_FAMILY.test(arg) && anyOp(p, on)) hit(n, 'op family tested');
		}
	});
}
report(found);
