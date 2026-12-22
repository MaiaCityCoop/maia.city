// (rule 23): no code is built from text at
// run time. Counts, in api, src, scripts, mods and db (tests left out):
//   - every reference to eval or Function, however reached: globalThis.eval, window['eval'],
//     (0, eval)(...), const e = eval, a destructured { Function } = globalThis, Function(name);
//   - a call of some value's .constructor(...), the way to Function from any function;
//   - setTimeout/setInterval (by any of those routes) given text instead of a function;
//   - loading node:vm: import, export from, require() or import().
// A comment or a string never counts and never hides one. `x instanceof Function` is a type test,
// not a use. Must be 0: write the code, or look the behaviour up in a table of functions.
import ts from 'typescript';
import { files, report } from './lib';
import { bare, imports, parse, refs } from './parse';

/** True when a value is text: a string, a template, or + with text on either side. */
const isText = (e: ts.Expression): boolean => {
	const b = bare(e);
	if (ts.isStringLiteralLike(b) || ts.isTemplateExpression(b)) return true;
	if (ts.isBinaryExpression(b) && b.operatorToken.kind === ts.SyntaxKind.PlusToken)
		return isText(b.left) || isText(b.right);
	if (ts.isCallExpression(b)) {
		const c = bare(b.expression);
		if (ts.isIdentifier(c) && c.text === 'String') return true;
		if (ts.isPropertyAccessExpression(c) && ['toString', 'join', 'concat'].includes(c.name.text))
			return true;
	}
	return false;
};

const found: string[] = [];
for (const path of files('api', 'src', 'scripts', 'mods', 'db')) {
	if (!/\.(ts|svelte|js|mjs|cjs)$/.test(path) || /\.test\.ts$|\.d\.ts$/.test(path)) continue;
	const p = parse(path);
	const hit = (n: ts.Node, what: string) =>
		found.push(
			`${path}:${p.line(n)} ${what} runs text as code: call a function instead (rule 23).`
		);
	for (const r of refs(p)) {
		const up = r.node.parent;
		if (ts.isBinaryExpression(up) && up.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword)
			continue;
		if (r.origins.includes('eval')) hit(r.node, 'eval()');
		else if (r.origins.includes('Function')) hit(r.node, 'new Function()');
		else if (
			ts.isPropertyAccessExpression(r.node) &&
			r.node.name.text === 'constructor' &&
			ts.isCallExpression(up) &&
			bare(up.expression) === r.node
		)
			hit(r.node, 'a .constructor() call');
		else if (
			r.origins.some((o) => o === 'setTimeout' || o === 'setInterval') &&
			(ts.isCallExpression(up) || ts.isNewExpression(up)) &&
			bare(up.expression) === r.node &&
			up.arguments?.[0] &&
			isText(up.arguments[0])
		)
			hit(r.node, 'a timer given a string');
	}
	for (const i of imports(p)) if (i.module === 'vm') hit(i.node, 'node:vm');
}
report(found);
