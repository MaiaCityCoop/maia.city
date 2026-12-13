// I-315. Shell, layout and shared templates.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const FILES = [
	'src/lib/ArtifactAuthors.svelte',
	'src/lib/Async.svelte',
	'src/lib/BlobImage.svelte',
	'src/lib/Icon.svelte',
	'src/lib/Logo.svelte',
	'src/lib/Waitlist.svelte',
	'src/lib/shell/AsideMeta.svelte',
	'src/lib/shell/AsideNav.svelte',
	'src/lib/shell/AsideSection.svelte',
	'src/lib/shell/BottomBar.svelte',
	'src/lib/shell/Shell.svelte',
	'src/routes/+layout.svelte',
	'src/routes/privacy-policy/+page.svelte',
	'src/routes/profile/+page.svelte',
	'src/routes/site-notice/+page.svelte'
];

test('all shell and layout templates exist', () => {
	expect(FILES.filter((f) => !existsSync(f))).toEqual([]);
});

test('Biome includes, lints and formats all of them', () => {
	const bin = 'node_modules/.bin/biome';
	expect(existsSync(bin), 'Biome is not installed').toBe(true);
	const r = spawnSync(bin, ['ci', '--colors=off', ...FILES], { encoding: 'utf8' });
	const out = `${r.stdout}\n${r.stderr}`;
	expect(r.status, out.slice(-4000)).toBe(0);
	expect(out).toContain(`Checked ${FILES.length} files`);
});
