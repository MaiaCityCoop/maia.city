// I-185 (rules 42 and 43 of I-175): every suppression and every skipped test says why. Counts, in
// api, scripts, mods, src, gates, test, e2e and db (gates/ since I-206 cleaned its locked sources; there
// only git-tracked files, as the judge's workspace also holds sources of other intents' drafts):
// - comments for linters we do not run (ESLint, Biome, oxlint, TSLint): they suppress nothing and
//   hide what they were for, so delete them (rule 42);
// - a prettier-ignore, svelte-ignore, @ts-expect-error, c8 or istanbul ignore without its reason: a
//   comment on the line above it, or (for @ts-expect-error) words after it on its line (rule 42);
// - a skipped or conditional test (test.skip, skipIf, if, todo, xit) without the intent it waits
//   for (I-n) on its line or the line above, and any .only, which silences every other test (rule 43).
// Must be 0.
import { files, text as read } from './lib';

const OPEN = String.raw`(?:\/\/|\/\*+|<!--|^\s*\*)\s*`;
const FOREIGN = new RegExp(`${OPEN}(eslint-(disable|enable)|biome-ignore|oxlint-disable|tslint:)`);
const NEEDS_REASON = new RegExp(
	`${OPEN}(prettier-ignore|svelte-ignore|@ts-expect-error|c8 ignore|istanbul ignore)(.*)$`
);
const SKIP = /\b(test|it|describe)\.(skip|skipIf|if|todo|todoIf)\b|\bx(it|test|describe)\(/;
const ONLY = /\b(test|it|describe)\.only\b/;
const COMMENT_LINE = /^\s*(\/\/|\/\*|\*|<!--)/;
const INTENT = /\bI-\d+\b/;

/** A reason on the line above: a comment that is not itself a directive. */
const reasonAbove = (above: string | undefined) =>
	!!above &&
	COMMENT_LINE.test(above) &&
	!FOREIGN.test(above) &&
	!NEEDS_REASON.test(above) &&
	/[A-Za-z]{3}/.test(above);

let count = 0;
const report = (path: string, line: number, what: string) => {
	count++;
	console.error(`${path}:${line} ${what}`);
};

const dirs = ['api', 'scripts', 'mods', 'src', 'gates', 'test', 'e2e', 'db'];
for (const f of files(...dirs)) {
	const path = f.replaceAll('\\', '/');
	if (!/\.(ts|tsx|svelte|js|mjs|sql)$/.test(path)) continue;
	const lines = read(f).split('\n');
	lines.forEach((line, i) => {
		const above = lines[i - 1];
		if (FOREIGN.test(line))
			return report(
				path,
				i + 1,
				'suppresses a linter we do not run (no ESLint, Biome or oxlint here): delete the comment (rule 42, I-175).'
			);
		const need = NEEDS_REASON.exec(line);
		if (need) {
			const after = need[2].replace(/-->|\*\/|^[\s:]+/g, '').trim();
			const inline = need[1] === '@ts-expect-error' && /[A-Za-z]{3}/.test(after);
			if (!inline && !reasonAbove(above))
				report(
					path,
					i + 1,
					`has ${need[1]} without its reason: say why in a comment on the line above (rule 42, I-175).`
				);
			return;
		}
		if (COMMENT_LINE.test(line)) return;
		if (ONLY.test(line))
			return report(
				path,
				i + 1,
				'runs only this test and silences the rest: remove .only (rule 43, I-175).'
			);
		if (SKIP.test(line) && !INTENT.test(line) && !INTENT.test(above ?? ''))
			report(
				path,
				i + 1,
				'skips a test without the intent it waits for: name it (I-n) on this line or the line above (rule 43, I-175).'
			);
	});
}
console.log(count);
