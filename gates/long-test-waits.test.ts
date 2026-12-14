// I-480: no ordinary test waits longer than 60 s. The suite limit is 60 s already (package.json's
// bun test --timeout 60000, GATE_TIMEOUT_MS in scripts/gate-results.ts); only a test's own limit
// raises it. This reads every suite under test/ and gates/ with the TypeScript compiler, so a comment
// or a string never counts, and refuses a limit or a sleep over 60 s, naming file and line:
//   - the last argument of test, it, describe and their hooks (test.each(...)(...), test.serial ...),
//     as a number or as { timeout };
//   - setDefaultTimeout(n), and any `timeout:` property in a test file;
//   - Bun.sleep(n), sleep(n) and setTimeout(fn, n).
// A value is read through numeric separators, + - * and a const in the same file. A limit it cannot
// read counts too: a limit hidden behind a call is a limit nobody can check. A sleep given a
// parameter (a helper's own ms) is not followed to its callers; G-35 (gates/arch/sleeps.ts) keeps
// sleeps to the retry helper.
// Protected suites (api/gates/pinned.ts) change with the tool, not here; test/self-drive.test.ts is
// I-484's.
import { expect, test } from 'bun:test';
import { pinned, suiteName } from '../api/gates/pinned';
import { ts } from './arch/parse';
import { files, text } from './arch/lib';

export const LIMIT_MS = 60_000;

const RUNNERS = new Set([
	'test',
	'it',
	'describe',
	'beforeAll',
	'afterAll',
	'beforeEach',
	'afterEach'
]);
const SLEEPS = new Set(['sleep', 'setTimeout']);

/** The name a call starts from: test.each(x)(...) and test.serial(...) both answer 'test'. */
const root = (e: ts.Expression): string | null => {
	if (ts.isIdentifier(e)) return e.text;
	if (ts.isPropertyAccessExpression(e)) return root(e.expression);
	if (ts.isCallExpression(e)) return root(e.expression);
	if (ts.isParenthesizedExpression(e)) return root(e.expression);
	return null;
};
const name = (e: ts.Expression) =>
	ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : null;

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
		if (ts.isPropertyAssignment(n) && name(n.name as ts.Expression) === 'timeout')
			check(n.initializer, 'timeout');
		if (ts.isCallExpression(n)) {
			const last = n.arguments[n.arguments.length - 1];
			const callee = name(n.expression);
			const from = root(n.expression);
			if (callee === 'setDefaultTimeout') check(n.arguments[0], 'setDefaultTimeout');
			else if (callee && SLEEPS.has(callee))
				check(n.arguments[callee === 'setTimeout' ? 1 : 0], callee, false);
			else if (
				from &&
				RUNNERS.has(from) &&
				n.arguments.length >= 2 &&
				last &&
				!ts.isObjectLiteralExpression(last) &&
				!ts.isFunctionLike(last) &&
				!ts.isStringLiteralLike(last)
			) {
				// The limit argument of a runner: only after the callback (test(name, fn, ms)).
				const before = n.arguments[n.arguments.length - 2];
				if (before && ts.isFunctionLike(before)) check(last, `${from} limit`);
			}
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
