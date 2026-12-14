// G (I-318) Pipeline facts are declared once. The repository's name is written out in one place,
// api/urls.ts REPOSITORY, and api and scripts import it (a GITHUB_REPOSITORY fallback included).
// Scripts call api code; they do not re-export it as a second copy (I-319 removed the last two,
// scripts/gh.ts's MERGEABLE_NOW and scripts/reconcile.ts).
import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { REPOSITORY } from '../api/urls';

const code = execFileSync('git', ['ls-files', 'api', 'scripts', 'src'], { encoding: 'utf8' })
	.split('\n')
	.filter((f) => /\.(ts|svelte)$/.test(f));
const read = (f: string) => readFileSync(f, 'utf8');

test('the repository name is written out once, in api/urls.ts', () => {
	expect(REPOSITORY).toBe('MaiaCityCoop/maia.city');
	const written = code.flatMap((f) =>
		(read(f).match(/['"`]MaiaCityCoop\/maia\.city['"`]/g) ?? []).map(() => f)
	);
	expect(written).toEqual(['api/urls.ts']);
});

test('every GITHUB_REPOSITORY fallback falls back to the one declaration', () => {
	const fallbacks = code.flatMap((f) =>
		[...read(f).matchAll(/GITHUB_REPOSITORY\s*\?\?\s*([\w'"`/.]+)/g)].map((m) => `${f}: ${m[1]}`)
	);
	expect(fallbacks.filter((f) => !f.endsWith(': REPOSITORY'))).toEqual([]);
});

test('scripts re-export no api code', () => {
	const shims = code.filter(
		(f) =>
			f.startsWith('scripts/') && /export\s+(\*|\{[^}]*\})\s+from\s+['"]\.\.\/api\//.test(read(f))
	);
	expect(shims).toEqual([]);
});
