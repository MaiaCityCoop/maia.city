// I-178 (rule 22 of I-175): no unsanitized HTML reaches the page. Counts, in src and static:
//   - {@html ...} anywhere but src/lib/Markdown.svelte (the one renderer, src/lib/markdown.ts,
//     shows raw HTML as text and keeps only http(s) links), unless its file draws one of our own
//     assets imported with ?url (a file we ship, such as the privacy policy or the landing scene);
//   - innerHTML, outerHTML, insertAdjacentHTML and document.write, which bypass Svelte entirely.
// Must be 0. Every violation is printed with its file and line.
import { files, text as read } from './lib';

const RENDERER = 'src/lib/Markdown.svelte';
const OWN_ASSET = /import\s+\w+\s+from\s+'[^']+\.(?:svg|html)\?url'/;
const RAW_DOM =
	/\.(?:innerHTML|outerHTML)\s*=|\binsertAdjacentHTML\s*\(|\bdocument\.write(?:ln)?\s*\(/;

let count = 0;
const flag = (f: string, line: number, what: string) => {
	count++;
	console.error(`${f}:${line} ${what} (rule 22, I-175).`);
};
for (const f of files('src', 'static')) {
	if (!/\.(ts|svelte|js|html)$/.test(f) || f.endsWith('.test.ts')) continue;
	const src = read(f);
	const ownAsset = OWN_ASSET.test(src);
	src.split('\n').forEach((text, i) => {
		if (text.includes('{@html') && f.replaceAll('\\', '/') !== RENDERER && !ownAsset)
			flag(f, i + 1, '{@html} renders unsanitized text: render it with <Markdown text={...} />');
		if (RAW_DOM.test(text))
			flag(f, i + 1, 'raw DOM HTML write: let Svelte render it, or use <Markdown text={...} />');
	});
}
console.log(count);
