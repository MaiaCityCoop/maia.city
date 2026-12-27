// The repository's size rule, held here too: files under 400 lines, functions under 80.
import { expect, test } from 'bun:test';
import { Glob } from 'bun';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const ROOT = new URL('../', import.meta.url).pathname;
const paths = [...new Glob('**/*.{ts,svelte}').scanSync(ROOT)];

test('files stay under 400 lines and functions under 80', () => {
	const found: string[] = [];
	for (const path of paths) {
		const source = readFileSync(ROOT + path, 'utf8');
		const lines = source.split('\n').length - 1;
		if (lines >= 400) found.push(`${path}: ${lines} lines`);
		if (!path.endsWith('.ts')) continue;
		const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
		const line = (pos: number) => file.getLineAndCharacterOfPosition(pos).line + 1;
		const visit = (node: ts.Node): void => {
			if (ts.isFunctionLike(node) && 'body' in node && node.body) {
				const body = node.body as ts.Node;
				const size = line(body.end) - line(body.getStart(file)) + 1;
				if (size >= 80)
					found.push(`${path}:${line(node.getStart(file))} a function of ${size} lines`);
			}
			ts.forEachChild(node, visit);
		};
		visit(file);
	}
	expect(found).toEqual([]);
});
