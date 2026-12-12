// I-183 (rule 7 of I-175): functions stay short enough to read whole. Parses api, src, scripts, delivery and
// mods (.ts and .js; tests left out) and counts functions, methods and arrow functions whose body runs
// over 80 lines. Long files have their own gate (G-128) and deep nesting its own (G-37). Split the
// function into named steps. A ratchet: it only falls.
import ts from 'typescript';
import { files, report, text } from './lib';

const MAX_LINES = 80;

const found: string[] = [];
for (const path of files('api', 'src', 'scripts', 'delivery', 'mods')) {
	if (!/\.(ts|js|mjs)$/.test(path) || /\.(test|d)\.ts$/.test(path)) continue;
	const sf = ts.createSourceFile(path, text(path), ts.ScriptTarget.Latest, true);
	const line = (pos: number) => sf.getLineAndCharacterOfPosition(pos).line + 1;
	const visit = (n: ts.Node) => {
		if (ts.isFunctionLike(n) && 'body' in n && n.body && ts.isBlock(n.body as ts.Node)) {
			const body = n.body as ts.Block;
			const lines = line(body.end) - line(body.getStart(sf)) + 1;
			if (lines > MAX_LINES) {
				found.push(
					`${path}:${line(n.getStart(sf))} a function of ${lines} lines (most ${MAX_LINES}): split it into named steps (I-183).`
				);
			}
		}
		ts.forEachChild(n, visit);
	};
	visit(sf);
}
report(found);
