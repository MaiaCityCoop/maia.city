// I-480: no ordinary test waits longer than 60 s. The suite limit is 60 s already (package.json's
// bun test --timeout 60000, GATE_TIMEOUT_MS in scripts/gate-results.ts); only a test's own limit
// raises it. This reads every suite under test/ and gates/ with the TypeScript compiler, so a comment
// or a string never counts, and refuses a limit or a sleep over 60 s, naming file and line:
//   - the last argument of test, it, describe and their hooks after the callback, however the
//     callback is given (test.each(...)(...), test.serial ..., under any name bun:test is imported
//     as, a namespace or a const alias), as a number or as { timeout };
//   - setDefaultTimeout(n) and jest.setTimeout(n), and any timeout property in a test file
//     (shorthand, quoted or computed key);
//   - Bun.sleep(n), sleep(n) and setTimeout(fn, n).
// A value is read through numeric separators, + - * and a const in the same file. A limit it cannot
// read counts too: a limit hidden behind a call is a limit nobody can check. A sleep given a
// parameter (a helper's own ms) is not followed to its callers; G-35 (gates/arch/sleeps.ts) keeps
// sleeps to the retry helper.
// Protected files (api/gates/pinned.ts) change with the tool, not here: test/self-drive.test.ts is
// I-484's, and every file under test/ and gates/ that is not a suite (helpers too) is protected.
import { expect, test } from 'bun:test';
import { pinned, suiteName } from '../api/gates/pinned';
import { ts } from './arch/parse';
import { files, text } from './arch/lib';

export const LIMIT_MS = 60_000;

/** What bun:test exports that takes a limit as its last argument, with how many come before it. */
const RUNNERS = new Map([
	['test', 2],
	['it', 2],
	['describe', 2],
	['beforeAll', 1],
	['afterAll', 1],
	['beforeEach', 1],
	['afterEach', 1]
]);

/** The name a call starts from: test.each(x)(...) and test.serial(...) both answer 'test'. */
const root = (e: ts.Expression): ts.Expression => {
	if (ts.isPropertyAccessExpression(e) && !ts.isIdentifier(e.expression)) return root(e.expression);
	if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression)) return e;
	if (ts.isCallExpression(e) || ts.isParenthesizedExpression(e)) return root(e.expression);
	return e;
};
const name = (e: ts.Node) =>
	ts.isIdentifier(e) || ts.isStringLiteralLike(e)
		? e.text
		: ts.isPropertyAccessExpression(e)
			? e.name.text
			: ts.isComputedPropertyName(e) && ts.isStringLiteralLike(e.expression)
				? e.expression.text
				: null;

export type Finding = { path: string; line: number; ms: number | null; what: string };

/** Every wait over the limit in one file's source; ms is null where the value cannot be read. */
export function longWaits(path: string, src: string): Finding[] {
	const sf = ts.createSourceFile(path, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
	const consts = new Map<string, ts.Expression>();
	const collect = (n: ts.Node) => {
		if (
			ts.isVariableDeclaration(n) &&
			ts.isIdentifier(n.name) &&
			n.initializer &&
			ts.isVariableDeclarationList(n.parent) &&
			n.parent.flags & ts.NodeFlags.Const
		)
			consts.set(n.name.text, n.initializer);
		ts.forEachChild(n, collect);
	};
	collect(sf);
	// bun:test under any local name: import { test as t }, import * as b, const t = test.
	const own = new Map<string, string>(
		[...RUNNERS.keys(), 'setDefaultTimeout', 'jest'].map((k) => [k, k])
	);
	const spaces = new Set<string>();
	for (const st of sf.statements) {
		if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
		if (st.moduleSpecifier.text !== 'bun:test') continue;
		const b = st.importClause?.namedBindings;
		if (b && ts.isNamespaceImport(b)) spaces.add(b.name.text);
		if (b && ts.isNamedImports(b))
			for (const e of b.elements) own.set(e.name.text, (e.propertyName ?? e.name).text);
	}
	for (const [alias, init] of consts)
		if (ts.isIdentifier(init) && own.has(init.text)) own.set(alias, own.get(init.text)!);
	/** What a callee is in bun:test: 'test' for test.each(x), t (an alias) or b.test. */
	const bun = (callee: ts.Expression): string | null => {
		const r = root(callee);
		if (ts.isIdentifier(r)) return own.get(r.text) ?? null;
		if (ts.isPropertyAccessExpression(r) && ts.isIdentifier(r.expression)) {
			if (spaces.has(r.expression.text)) return r.name.text;
			const base = own.get(r.expression.text);
			if (base === 'jest' && r.name.text === 'setTimeout') return 'setDefaultTimeout';
			return base ?? null;
		}
		return null;
	};
	const value = (e: ts.Expression, seen = new Set<string>()): number | null => {
		if (ts.isNumericLiteral(e)) return Number(e.text.replace(/_/g, ''));
		if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e)) return value(e.expression, seen);
		if (ts.isPrefixUnaryExpression(e) && e.operator === ts.SyntaxKind.MinusToken) {
			const v = value(e.operand, seen);
			return v === null ? null : -v;
		}
		if (ts.isBinaryExpression(e)) {
			const [a, b] = [value(e.left, seen), value(e.right, seen)];
			if (a === null || b === null) return null;
			const op = e.operatorToken.kind;
			if (op === ts.SyntaxKind.PlusToken) return a + b;
			if (op === ts.SyntaxKind.MinusToken) return a - b;
			if (op === ts.SyntaxKind.AsteriskToken) return a * b;
			return null;
		}
		if (ts.isIdentifier(e) && consts.has(e.text) && !seen.has(e.text)) {
			seen.add(e.text);
			return value(consts.get(e.text)!, seen);
		}
		return null;
	};
	const out: Finding[] = [];
	const check = (e: ts.Expression | undefined, what: string, unread = true) => {
		if (!e) return;
		const ms = value(e);
		if ((ms === null && unread) || (ms !== null && ms > LIMIT_MS))
			out.push({ path, line: sf.getLineAndCharacterOfPosition(e.getStart()).line + 1, ms, what });
	};
	const visit = (n: ts.Node) => {
		if (ts.isPropertyAssignment(n) && name(n.name) === 'timeout') check(n.initializer, 'timeout');
		if (ts.isShorthandPropertyAssignment(n) && n.name.text === 'timeout') check(n.name, 'timeout');
		if (ts.isCallExpression(n)) {
			const args = n.arguments;
			const last = args[args.length - 1];
			const callee = name(n.expression);
			const of = bun(n.expression);
			const before = of === null ? undefined : RUNNERS.get(of);
			if (of === 'setDefaultTimeout') check(args[0], 'setDefaultTimeout');
			else if (before !== undefined && args.length > before) {
				// The limit argument of a runner, after its callback however given (test(name, fn, ms)).
				if (last && !ts.isObjectLiteralExpression(last) && !ts.isFunctionLike(last))
					check(last, `${of} limit`);
			} else if (callee === 'sleep' || callee === 'setTimeout')
				check(args[callee === 'setTimeout' ? 1 : 0], callee, false);
		}
		ts.forEachChild(n, visit);
	};
	visit(sf);
	return out.sort((a, b) => a.line - b.line);
}

/** The suites this check reads: under test/ and gates/, not protected. */
export const suites = () =>
	[...files('test'), ...files('gates')].filter((p) => suiteName.test(p) && !pinned(p));

const say = (f: Finding) =>
	`${f.path}:${f.line} ${f.what} ${f.ms === null ? 'cannot be read' : `${f.ms} ms`}`;

test('the check names a limit or sleep over 60 s with its file and line', () => {
	const src = `import { beforeAll, setDefaultTimeout, test } from 'bun:test';
const LONG = 4 * 60_000;
// test('in a comment', () => {}, 240_000);
const s = "test('in a string', () => {}, 240_000)";
test('ok', () => {}, 60_000);
test('long', () => {}, 240_000);
test('named', async () => {}, LONG);
test.each([1, 2])('each %d', () => {}, 120000);
test('options', () => {}, { timeout: 61_000 });
beforeAll(() => {}, 90_000);
setDefaultTimeout(70_000);
test('sleeps', async () => {
	await Bun.sleep(65_000);
	setTimeout(() => {}, 1e5);
	const wait = (ms: number) => setTimeout(() => {}, ms);
	spawnSync('x', [], { timeout: 30_000 });
}, Number(process.env.T));
`;
	expect(longWaits('gates/x.test.ts', src).map(say)).toEqual([
		'gates/x.test.ts:6 test limit 240000 ms',
		'gates/x.test.ts:7 test limit 240000 ms',
		'gates/x.test.ts:8 test limit 120000 ms',
		'gates/x.test.ts:9 timeout 61000 ms',
		'gates/x.test.ts:10 beforeAll limit 90000 ms',
		'gates/x.test.ts:11 setDefaultTimeout 70000 ms',
		'gates/x.test.ts:13 sleep 65000 ms',
		'gates/x.test.ts:14 setTimeout 100000 ms',
		'gates/x.test.ts:17 test limit cannot be read'
	]);
});

test('a limit is found however the runner, its callback or the key is named', () => {
	const src = `import * as b from 'bun:test';
import { test as t, beforeAll as before, setDefaultTimeout as limit, jest } from 'bun:test';
const slow = async () => {};
const timeout = 240_000;
const u = t;
test('by name', slow, 240_000);
before(slow, 90_000);
t('alias', () => {}, 240_000);
b.test.each([1])('namespace %d', slow, 240_000);
u('const alias', slow, 240_000);
limit(240_000);
jest.setTimeout(240_000);
test('shorthand', slow, { timeout });
test('quoted', slow, { 'timeout': 240_000 });
test('computed', slow, { ['timeout']: 240_000 });
describe('fine', () => {}, 30_000);
test('fine', slow);
`;
	expect(longWaits('gates/y.test.ts', src).map(say)).toEqual([
		'gates/y.test.ts:6 test limit 240000 ms',
		'gates/y.test.ts:7 beforeAll limit 90000 ms',
		'gates/y.test.ts:8 test limit 240000 ms',
		'gates/y.test.ts:9 test limit 240000 ms',
		'gates/y.test.ts:10 test limit 240000 ms',
		'gates/y.test.ts:11 setDefaultTimeout 240000 ms',
		'gates/y.test.ts:12 setDefaultTimeout 240000 ms',
		'gates/y.test.ts:13 timeout 240000 ms',
		'gates/y.test.ts:14 timeout 240000 ms',
		'gates/y.test.ts:15 timeout 240000 ms'
	]);
});

test('protected suites are left to the tool, ordinary ones are read', () => {
	const read = suites();
	expect(read).toContain('gates/actor-sim.test.ts');
	expect(read).toContain('gates/long-test-waits.test.ts');
	expect(read).not.toContain('test/self-drive.test.ts');
});

test('no ordinary test under test/ or gates/ waits longer than 60 s', () => {
	const found = suites().flatMap((p) => longWaits(p, text(p)));
	expect(found.map(say)).toEqual([]);
});
