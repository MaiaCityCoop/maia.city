// G (I-27) Guard clauses: counts control blocks (if, for, while, switch, try) nested deeper
// than 3 inside one function in api/, src/ and scripts/. Deal with bad cases first, return early.
import { files, text } from './lib';
import ts from 'typescript';

const NESTS = new Set([
	ts.SyntaxKind.IfStatement,
	ts.SyntaxKind.ForStatement,
	ts.SyntaxKind.ForOfStatement,
	ts.SyntaxKind.ForInStatement,
	ts.SyntaxKind.WhileStatement,
	ts.SyntaxKind.DoStatement,
	ts.SyntaxKind.SwitchStatement,
	ts.SyntaxKind.TryStatement
]);
let n = 0;
function walk(node: ts.Node, depth: number) {
	if (ts.isFunctionLike(node)) depth = 0;
	// else-if chains are one level, not a nest.
	const elseIf =
		ts.isIfStatement(node) && ts.isIfStatement(node.parent) && node.parent.elseStatement === node;
	if (NESTS.has(node.kind) && !elseIf) {
		depth++;
		if (depth === 4) n++;
	}
	ts.forEachChild(node, (c) => walk(c, depth));
}
for (const f of files('api', 'src', 'scripts').filter((f) => f.endsWith('.ts'))) {
	const src = ts.createSourceFile(f, text(f), ts.ScriptTarget.Latest, true);
	walk(src, 0);
}
console.log(n);
