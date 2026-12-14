// G (I-69) Gates are grouped into Skills, and the Gates view becomes Skills. Samuel, 2026-12-07:
// about 90 gates and guidelines in one flat list; he approved six Skills (Security, Delivery,
// Coding, Intent, Interface, avenMAIA); v2 (I-103) adds Brain, v3 (I-130) Stories and Billing. Every gate belongs to exactly one, set with gate.skill
// (a grouping: no new version); gate.audit names active gates without one; the nav, dashboard
// and view say Skills and list gates by Skill.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { SKILLS } from '../api/shared';
import { activeGate } from '../test/helpers/active-gate';
import { gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const { run, actors } = useLocal('gate-skills');

const gate = (title: string) =>
	activeGate(actors.admin, gateDef(`gates/${title}.test.ts`, { title, scope: 'global' }));

test('the Skills, in order', () => {
	expect([...SKILLS]).toEqual([
		'Security',
		'Delivery',
		'Coding',
		'Intent',
		'Interface',
		'avenMAIA',
		'Brain',
		'Stories',
		'Billing'
	]);
});

test('a gate belongs to exactly one Skill, set without a new version', async () => {
	const g = await gate('skilled');
	let audit = await run('gate.audit');
	expect(audit.no_skill).toContain(audit.gates.find((x: { id: string }) => x.id === g.id).name);
	await run('gate.skill', { gate: g.id, skill: 'Security' });
	await run('gate.skill', { gate: g.id, skill: 'Delivery' });
	const lib = (await run('gate.library')) as { id: string; skill: string; def_hash: string }[];
	const row = lib.find((x) => x.id === g.id)!;
	expect(row.skill).toBe('Delivery');
	expect(row.def_hash).toBe(g.def_hash);
	audit = await run('gate.audit');
	expect(audit.no_skill).not.toContain(audit.gates.find((x: { id: string }) => x.id === g.id).name);
});

test('a Skill outside the list is refused', async () => {
	const g = await gate('unskilled');
	await expect(run('gate.skill', { gate: g.id, skill: 'Misc' })).rejects.toThrow(/bad_input/);
});

test('the app registry, the dashboard and the view say Skills and list gates by Skill', async () => {
	// I-154: no tab bar; the Dashboard tile comes from the app registry.
	const { APPS } = await import('../src/lib/apps');
	expect(APPS.find((a) => a.view === 'gates')?.title).toBe('Skills');
	expect(APPS.map((a) => a.title)).not.toContain('Gates');
	const dash = readFileSync('src/lib/Dashboard.svelte', 'utf8');
	expect(dash).toContain('aria-label="Open {app.title.toLowerCase()}"');
	expect(dash).toMatch(/class="title">\{app\.title\}</);
	const lib = readFileSync('src/lib/GateLibrary.svelte', 'utf8');
	// I-196: the top bar says Skills, from the registry; the library draws no title of its own.
	const { routeTitle } = await import('../src/lib/apps');
	expect(routeTitle('gates')).toBe('Skills');
	expect(lib).not.toMatch(/<h2>Skills<\/h2>/);
	expect(lib).toMatch(/import \{[^}]*SKILLS[^}]*\} from '\.\.\/\.\.\/api\/shared'/);
	expect(lib).toMatch(/\{#each groups as group/);
});

test('the intent page lists no gates by Skill; intent.get hands each gate its Skill', async () => {
	// I-463: its own gates stand in Done when, the general checks are one line there.
	const detail = readFileSync('src/lib/IntentDetail.svelte', 'utf8');
	expect(detail).toMatch(/<DoneWhen /);
	expect(detail).not.toMatch(/SKILLS|GateRow|intent\??\.gates/);
	// intent.get hands each gate its Skill.
	const g = await gate('on-an-intent');
	await run('gate.skill', { gate: g.id, skill: 'Intent' });
	const i = await run('intent.create', { title: 'Skilled intent' });
	await run('intent.require', { intent: i.id, gate: g.id });
	const got = await run('intent.get', { intent: i.id });
	const mine = got.gates.find((x: { id: string }) => x.id === g.id);
	expect([mine.skill, mine.required]).toEqual(['Intent', true]);
});
