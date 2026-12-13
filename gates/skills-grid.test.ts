// G (I-84) The Skills view is a grid. Samuel, 2026-12-08: the view listed all 111 gates under
// 'No skill yet'; he expects one tile per Skill (name, what it protects, how many gates and
// guidelines, pass state) and, on opening one, that Skill's gates and guidelines with a way back.
// gate.define takes the Skill, so a new gate does not land in 'No skill yet'.
import { plural } from '../src/lib/format';
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { User } from '../api/identity';
import { gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const person: User = { id: 'u-ada', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { run } = useLocal('gate-skillsgrid', { as: person });

const define = (title: string, skill?: string) =>
	run('gate.define', gateDef(`gates/${title}.test.ts`, { title, ...(skill ? { skill } : {}) }));

test('gate.define takes the Skill, so a new gate never lands without one', async () => {
	// No gate.activate: I-73 removes it; a defined gate shows in the library with its Skill.
	const g = await define('with-skill', 'Delivery');
	const lib = (await run('gate.library')) as { id: string; skill: string | null }[];
	expect(lib.find((x) => x.id === g.id)?.skill).toBe('Delivery');
	await expect(define('bad-skill', 'Misc')).rejects.toThrow(/bad_input/);
});

test('the view is a grid of Skill tiles; opening one shows its gates with a way back', () => {
	const lib = readFileSync('src/lib/GateLibrary.svelte', 'utf8');
	const grid = lib.slice(lib.indexOf('<div class="grid">'), lib.indexOf('<ul class="list panel">'));
	expect(grid.length).toBeGreaterThan(0);
	expect(grid).toMatch(/class="tile panel"/);
	expect(grid).toMatch(/data-state=\{stateOf\(group\.gates\)\}/);
	expect(grid).toMatch(/onclick=\{\(\) => onSkill\(group\.skill\)\}/);
	expect(grid).toMatch(/group\.line/);
	expect(grid).toContain("plural(group.gates.length - guidelines, 'gate')");
	expect(grid).toContain("plural(guidelines, 'guideline')");
	for (const word of ['gate', 'guideline']) {
		expect([0, 1, 2].map((n) => plural(n, word))).toEqual([
			`0 ${word}s`,
			`1 ${word}`,
			`2 ${word}s`
		]);
	}
	expect(grid).not.toMatch(/class="row"/);
	// v2 (I-119): the way back is the round button at the bottom left. v3 (I-196): it is the shell's
	// bottom bar's, handed over with useShell; the open Skill is its gate list.
	const detail = lib.slice(lib.indexOf('<ul class="list panel">'));
	expect(lib).toMatch(/back: \{ to: 'skills', onclick: \(\) => onSkill\(null\) \}/);
	expect(detail).toMatch(/\{#each shown as g/);
	const page = readFileSync('src/routes/+page.svelte', 'utf8');
	expect(page).toMatch(/skill=\{route\.s\}/);
	expect(page).toMatch(/url\.searchParams\.set\('s', route\.s\)/);
});
