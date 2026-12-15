// I-185 (rules 47 and 49 of I-175): a module is found by its name and imports by name. Counts, in
// api, scripts, mods, src, gates, test, e2e and db:
// - a default export in a .ts or .tsx file (rule 47): export it by name, so every import says what
//   it takes and a rename reaches every caller. Svelte components are default by design and do not
//   count. The one approved exception: api/fn.ts, whose default export is what Neon Functions runs
//   (api/index.ts's went with I-206);
// - a file name that breaks the pattern (rule 49): .ts and .tsx in kebab-case (dotted parts allowed,
//   as in data.svelte.ts or x.test.ts) or SvelteKit's +page/+layout/+server; .svelte in PascalCase
//   or SvelteKit's +page/+layout;
// - a test placed where nothing runs it (rule 49): *.test.ts only under test/ or gates/ (bun test),
//   *.spec.ts only under e2e/ (Playwright), a mod's *.test.tsx only beside its hooks (Claude Code).
// Must be 0.
import { files, report, text } from './lib';

/** Where a default export is still loaded by name 'default': the platform. */
const DEFAULT_ENTRIES = new Set(['api/fn.ts']);
const KEBAB =
	/^([a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)*|\+(page|layout|server)(\.server)?)\.(ts|tsx|js|mjs)$/;
const COMPONENT = /^([A-Z][A-Za-z0-9]*|\+(page|layout|error)(@[a-z]*)?)\.svelte$/;
const DEFAULT_EXPORT = /^\s*export\s+default\b/;

const found: string[] = [];
const flag = (path: string, line: number, what: string) => found.push(`${path}:${line} ${what}`);

const dirs = ['api', 'scripts', 'mods', 'src', 'gates', 'test', 'e2e', 'db'];
for (const path of files(...dirs)) {
	if (path.startsWith('test/golden/') || !/\.(ts|tsx|js|mjs|svelte)$/.test(path)) continue;
	const name = path.slice(path.lastIndexOf('/') + 1);
	if (path.endsWith('.svelte') ? !COMPONENT.test(name) : !KEBAB.test(name))
		flag(
			path,
			1,
			path.endsWith('.svelte')
				? 'is not named like a component: PascalCase.svelte, or +page/+layout (rule 49, I-175).'
				: 'is not named in kebab-case: lower-case words joined by hyphens (rule 49, I-175).'
		);
	const test = /\.test\.tsx?$/.test(name);
	const spec = /\.spec\.tsx?$/.test(name);
	const placed =
		(test &&
			(/^(test|gates)\//.test(path) || /^mods\/[^/]+\/hooks\/[^/]+\.test\.tsx$/.test(path))) ||
		(spec && path.startsWith('e2e/'));
	if ((test || spec) && !placed)
		flag(
			path,
			1,
			'is a test where nothing runs it: *.test.ts goes under test/ or gates/, *.spec.ts under e2e/ (rule 49, I-175).'
		);
	if (path.endsWith('.svelte') || DEFAULT_ENTRIES.has(path)) continue;
	text(path)
		.split('\n')
		.forEach((line, i) => {
			if (DEFAULT_EXPORT.test(line))
				flag(
					path,
					i + 1,
					'has a default export: export it by name and import it by that name (rule 47, I-175).'
				);
		});
}
report(found);
