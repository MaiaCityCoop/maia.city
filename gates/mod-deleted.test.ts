// G (I-282) The maia mod is gone. Live's rules reach a session through CLAUDE.md and rules.get
// (I-278). So nothing is left for the mod to carry: no mods/maia, no marketplace that lists it, and
// no code that still reads, imports or installs it.
import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const tracked = () =>
	spawnSync('git', ['ls-files'], { encoding: 'utf8' })
		.stdout.split('\n')
		.filter((f) => f && existsSync(f));

test('the mod and its marketplace are deleted', () => {
	expect(existsSync('mods/maia'), 'mods/maia is still there').toBe(false);
	expect(existsSync('.claude-plugin/marketplace.json'), 'the marketplace is still there').toBe(
		false
	);
	expect(tracked().filter((f) => f.startsWith('mods/maia/'))).toEqual([]);
});

test('no code reads, imports or installs the mod', () => {
	// A path given to the file system or to import, or the install line: not a fixture's string.
	const uses =
		/(?:readFileSync|readdirSync|existsSync|import)\(\s*(?:new URL\()?['"`](?:\.\.\/)*mods\/maia|^import [^\n]*from ['"](?:\.\.\/)+mods\/maia|plugin install maia@/m;
	const self = 'gates/mod-deleted.test.ts';
	const found = tracked()
		.filter((f) => f !== self && /\.(ts|tsx|js|json|md|svelte)$/.test(f))
		.filter((f) => uses.test(readFileSync(f, 'utf8')));
	expect(found).toEqual([]);
});
