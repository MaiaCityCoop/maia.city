// G (I-27) No emojis in UI, code, configs or docs: plain text or drawn icons.
import { tracked, text } from './lib';
const re = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{1F900}-\u{1F9FF}]/gu;
const roots = new Set(['README.md', 'CLAUDE.md', 'package.json', 'neon.ts']);
let n = 0;
for (const f of tracked()) {
	if (
		!roots.has(f) &&
		!/^(src|api|scripts|db|e2e|test|\.github)\/.*\.(ts|svelte|js|json|sql|yml|yaml|md|html|css)$/.test(
			f
		)
	)
		continue;
	n += (text(f).match(re) ?? []).length;
}
console.log(n);
