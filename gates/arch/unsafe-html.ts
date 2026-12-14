// I-178 (rule 22 of I-175), read from the code by I-483: no unsanitized HTML reaches the page.
// Counts, in src and static:
//   - {@html ...} (with or without a space after the brace) in a component's markup anywhere but
//     src/lib/Markdown.svelte (the one renderer, src/lib/markdown.ts, shows raw HTML as text and
//     keeps only http(s) links), unless its file draws one of our own assets imported with ?url (a
//     file we ship, such as the privacy policy or the landing scene);
//   - in code: a write to innerHTML or outerHTML (=, +=, by dot or by ['key']), either one as a key
//     of an object given a value that is not a literal text (Object.assign(el, { innerHTML })),
//     and any use of insertAdjacentHTML or of write / writeln of a document (the global one, a
//     popup's w.document, called, renamed, bound or by ['key']), which bypass Svelte entirely.
//   - the same writes in a component's markup or a static .html page, read as text.
// A comment, a string or a line break in code never hides or fakes one. Must be 0.
import ts from 'typescript';
import { files, report, text } from './lib';
import { bare, each, origins, parse } from './parse';

const RENDERER = 'src/lib/Markdown.svelte';
const OWN_ASSET = /import\s+\w+\s+from\s+'[^']+\.(?:svg|html)\?url'/;
const HTML_TAG = /\{\s*@html\b/;
const RAW_DOM =
	/\.(?:innerHTML|outerHTML)\s*\+?=|\binsertAdjacentHTML\b|\bdocument\.write(?:ln)?\s*\(/;
const MARKUP = 'raw DOM HTML write: let Svelte render it, or use <Markdown text={...} />';
const WRITES = new Set(['innerHTML', 'outerHTML']);

/** The member's name, by dot or by a literal key. */
const key = (e: ts.Node) =>
	ts.isPropertyAccessExpression(e)
		? e.name.text
		: ts.isElementAccessExpression(e) && ts.isStringLiteralLike(bare(e.argumentExpression))
			? (bare(e.argumentExpression) as ts.StringLiteralLike).text
			: undefined;

/** True when a receiver is a document: one named document, or any x.document (w.document). */
const documentOf = (e: ts.Expression) => {
	const b = bare(e);
	return (ts.isIdentifier(b) && b.text === 'document') || key(b) === 'document';
};

const assigns = (k: ts.SyntaxKind) =>
	k >= ts.SyntaxKind.FirstAssignment && k <= ts.SyntaxKind.LastAssignment;

const found: string[] = [];
for (const path of files('src', 'static')) {
	if (!/\.(ts|svelte|js|html)$/.test(path) || path.endsWith('.test.ts')) continue;
	const flag = (line: number, what: string) =>
		found.push(`${path}:${line} ${what} (rule 22, I-175).`);
	const src = text(path);
	if (!path.endsWith('.ts') && !path.endsWith('.js')) {
		// Markup is read as text: blank the script blocks, the parse reads those below.
		// A static page keeps its scripts in the text: they are read the same way.
		const markup = path.endsWith('.html')
			? src
			: src.replace(
					/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/g,
					(_, a, body, z) => a + body.replace(/[^\n]/g, ' ') + z
				);
		const ownAsset = OWN_ASSET.test(src);
		markup.split('\n').forEach((line, i) => {
			if (HTML_TAG.test(line) && path !== RENDERER && !ownAsset)
				flag(i + 1, '{@html} renders unsanitized text: render it with <Markdown text={...} />');
			if (RAW_DOM.test(line)) flag(i + 1, MARKUP);
		});
		if (path.endsWith('.html')) continue;
	}
	const p = parse(path);
	each(p, (n) => {
		const k = key(n);
		if (k && WRITES.has(k)) {
			let c: ts.Node = n;
			while (ts.isParenthesizedExpression(c.parent) || ts.isNonNullExpression(c.parent))
				c = c.parent;
			const up = c.parent;
			if (ts.isBinaryExpression(up) && up.left === c && assigns(up.operatorToken.kind))
				flag(p.line(n), MARKUP);
		} else if (k === 'insertAdjacentHTML') flag(p.line(n), MARKUP);
		else if (
			(k === 'write' || k === 'writeln') &&
			(origins(p, n as ts.Expression).includes(`document.${k}`) ||
				documentOf((n as ts.PropertyAccessExpression).expression))
		)
			flag(p.line(n), MARKUP);
		else if (
			(ts.isPropertyAssignment(n) || ts.isShorthandPropertyAssignment(n)) &&
			ts.isObjectLiteralExpression(n.parent)
		) {
			const name = ts.isComputedPropertyName(n.name) ? bare(n.name.expression) : n.name;
			const value = ts.isPropertyAssignment(n) ? bare(n.initializer) : undefined;
			const fixed = !!value && ts.isStringLiteralLike(value);
			if (
				(ts.isIdentifier(name) || ts.isStringLiteralLike(name)) &&
				WRITES.has(name.text) &&
				!fixed
			)
				flag(p.line(n), MARKUP);
		}
	});
}
report(found);
