// I-315. Account, chat, landing and route templates.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const lib = [
	'Auth',
	'AuthCard',
	'EmailLevel',
	'Identities',
	'Members',
	'Membership',
	'Profile',
	'RenameField',
	'Landing',
	'Legal',
	'NavPill',
	'ProgressBar',
	'MaiaChat',
	'ChatImages',
	'ChatSteps',
	'ChatThinking',
	'VoiceInput'
];
const routes = ['', 'consent/', 'login/'];
const files = [
	...lib.map((n) => `src/lib/${n}.svelte`),
	...routes.map((r) => `src/routes/${r}+page.svelte`)
];

test('account, chat, landing and route templates exist', () => {
	expect(files.filter((f) => !existsSync(f))).toEqual([]);
});

test('MaiaChat has no formatter suppressions', () => {
	expect(readFileSync('src/lib/MaiaChat.svelte', 'utf8')).not.toMatch(
		/prettier-ignore|biome-ignore(?:-all)? format/
	);
});

test('biome ci passes on the views', () => {
	const r = spawnSync('node_modules/.bin/biome', ['ci', '--colors=off', ...files], {
		encoding: 'utf8'
	});
	expect(r.status, `${r.error ?? ''}${r.stdout}\n${r.stderr}`.slice(-4000)).toBe(0);
	expect(r.stdout + r.stderr).toContain(`Checked ${files.length} files`);
});
