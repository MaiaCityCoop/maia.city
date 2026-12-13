// I-180 (rules 24 and 28 of I-175): an error is never dropped without a word. Counts, in api, scripts,
// mods and src, every place that swallows a failure without saying why: an empty catch block, and a
// rejection handler that only returns a fallback (.catch(() => null | undefined | [] | false | {}),
// .then(ok, () => {})), unless a comment on its line or the line above says why the failure is safe
// to drop. Say why, log it (api/log.ts), or let it fail. 29 on 2026-12-09; locked at 0 by I-244.
import { files, text as read } from './lib';

const FALLBACK = String.raw`(?:\{\s*\}|undefined|null|void 0|false|true|0|''|""|\[\])`;
const SWALLOW = new RegExp(
	String.raw`\.catch\(\s*(?:\(\s*\w*\s*\)|\w+)\s*=>\s*${FALLBACK}\s*\)|\.then\([^;]*,\s*\(\s*\w*\s*\)\s*=>\s*${FALLBACK}\s*\)`
);
const EMPTY_CATCH = /catch\s*(?:\([^)]*\))?\s*\{\s*\}/;
const SAID = /\/\/|\/\*/;

let count = 0;
for (const f of files('api', 'scripts', 'mods', 'src')) {
	const path = f.replaceAll('\\', '/');
	if (!/\.(ts|tsx|svelte|mjs)$/.test(path) || path.endsWith('.test.ts')) continue;
	const lines = read(f).split('\n');
	lines.forEach((line, i) => {
		const t = line.trim();
		if (t.startsWith('//') || t.startsWith('*')) return;
		const what = EMPTY_CATCH.test(t)
			? 'an empty catch'
			: SWALLOW.test(t)
				? 'a swallowed rejection'
				: null;
		if (!what) return;
		const said = SAID.test(t) || /^\s*(\/\/|\/\*|\*)/.test(lines[i - 1] ?? '');
		if (said && what !== 'an empty catch') return;
		count++;
		console.error(
			`${path}:${i + 1} ${what} drops an error silently: say why on this line or the one above, log it, or let it fail (rules 24 and 28, I-175).`
		);
	});
}
console.log(count);
