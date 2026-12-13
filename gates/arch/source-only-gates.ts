// I-93: a gate should run what it guards, not only match its text. Counts gate test files that
// never import the app (api, scripts, src, mods, db), never start it (startLocal, or the one
// fixture useLocal / startTestLocal, I-347) and never spawn a process:
// they can only read source. Only files git tracks count: the gates workspace also holds sources
// written from live. 10 on 2026-12-08. Prints the count; the rule is <= 10 and the ratchet
// tightens it as they become behaviour tests.
import { files, text, tracked, code } from './lib';

const RUNS =
	/from '\.\.\/(\.\.\/)?(api|scripts|src|mods|db)|import\('\.\.\/(\.\.\/)?(api|scripts|src|mods)|spawn|fetch\(|startLocal|useLocal\(|startTestLocal\(/;
// A shared fixture counts only when the suite calls it and its tracked
// implementation boots the local app. Importing an unused helper is insufficient.
function startsFixture(src: string) {
	const suite = code(src);
	for (const [, name, file] of suite.matchAll(
		/import\s*{\s*(\w+)\s*}\s*from\s*['"]\.\.\/test\/helpers\/([\w-]+)['"]/g
	)) {
		const path = 'test/helpers/' + file + '.ts';
		if (!tracked().includes(path) || !new RegExp('\\b' + name + '\\s*\\(').test(suite)) continue;
		const helper = code(text(path));
		if (
			new RegExp('export function ' + name + '\\s*\\([^)]*\\)\\s*\\{[^}]*\\buseLocal\\(').test(
				helper
			)
		)
			return true;
	}
	return false;
}
const only = files('gates')
	.filter((f) => f.endsWith('.test.ts'))
	.filter((f) => !RUNS.test(text(f)) && !startsFixture(text(f)));
for (const f of only) console.error(f);
console.log(only.length);
