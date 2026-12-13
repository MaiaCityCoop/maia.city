// I-373. One scan enforces file and function size independently. Both must be zero.
import ts from 'typescript';
import { files, report, text } from './lib';

const MAX_BODY = 80,
	MAX_FILE = 400;

const found: string[] = [];
for (const path of files('api', 'src', 'scripts', 'delivery', 'mods', 'e2e')) {
	if (!/\.(ts|tsx|svelte|js|mjs)$/.test(path)) continue;
	const source = text(path);
	if (/\.(ts|tsx|svelte)$/.test(path)) {
		const size = source.split('\n').length - Number(source.endsWith('\n'));
		if (size > MAX_FILE) found.push(path + ': ' + size + ' lines');
	}
	if (path.startsWith('e2e/') || !/\.(ts|js|mjs)$/.test(path) || /\.(test|d)\.ts$/.test(path))
		continue;
	const sf = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
	const line = (pos: number) => sf.getLineAndCharacterOfPosition(pos).line + 1;
	const visit = (n: ts.Node) => {
		if (ts.isFunctionLike(n) && 'body' in n && n.body && ts.isBlock(n.body as ts.Node)) {
			const body = n.body as ts.Block;
			const lines = line(body.end) - line(body.getStart(sf)) + 1;
			if (lines > MAX_BODY) {
				found.push(
					`${path}:${line(n.getStart(sf))} a function of ${lines} lines (most ${MAX_BODY}): split it into named steps (I-183).`
				);
			}
		}
		ts.forEachChild(n, visit);
	};
	visit(sf);
}
report(found);
