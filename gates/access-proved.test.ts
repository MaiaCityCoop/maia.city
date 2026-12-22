// I-349 The access model is proved in Lean. gates/proofs/lean/Ladder/Access.lean models api/access's authorize
// and proves, for every access spec: deny by default, an agent never above its person, human-only
// and access-granting capabilities never an agent's, no role no access, and a client restriction
// only for the named clients. Of the real files it proves the includes graph acyclic and, by the
// kernel, that the model decides as the TypeScript authorize did for every principal kind and
// capability. This gate holds the TypeScript half: gates/proofs/lean/Ladder/AccessData.lean must be exactly
// what scripts/lean-access.ts writes now from api/access's files and authorize, so a change to the
// files or to authorize that the model does not follow breaks the proof CI's proofs job builds.
// CI's proofs job builds the real thing.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

describe('the model reads the real files', () => {
	test('gates/proofs/lean/Ladder/AccessData.lean is what scripts/lean-access.ts writes now', async () => {
		const { accessData } = await import('../scripts/lean-access');
		expect(read('gates/proofs/lean/Ladder/AccessData.lean')).toBe(accessData());
	});
	test('it covers every declared capability and every principal kind', async () => {
		const { accessData } = await import('../scripts/lean-access');
		const caps = Object.keys((await import('../api/access')).declared());
		const data = accessData();
		expect(data).toContain(`def declared : Nat := ${caps.length}`);
		for (const c of caps) expect(data).toContain(` ${c}\n`);
		for (const kind of ['admin, person', 'admin, agent avenMAIA', 'no role, person'])
			expect(data).toContain(kind);
	});
	test('the TypeScript answers it records are the ones authorize gives', async () => {
		const { accessData } = await import('../scripts/lean-access');
		// An admin's agent of an unknown client has less than the admin: no human-only capability.
		const row = (kind: string) =>
			accessData()
				.split('\n')
				.find((l) => l.endsWith(kind));
		const count = (kind: string) => Number(/-- (\d+) allowed/.exec(row(kind) ?? '')?.[1]);
		expect(count('admin, agent Some Other Agent')).toBeLessThan(count('admin, person'));
		expect(count('no role, person')).toBe(0);
		expect(count('traveler, agent avenMAIA')).toBe(0);
	});
});

describe('the proofs', () => {
	const access = read('gates/proofs/lean/Ladder/Access.lean');
	test('every theorem the intent names is stated', () => {
		for (const name of [
			'deny_undeclared',
			'deny_by_default',
			'agent_within_person',
			'person_within_role',
			'people_only_never_agent',
			'no_role_nothing',
			'client_restricted',
			'includes_ordered',
			'fuel_enough',
			'client_groups_are_agent_groups',
			'agrees_with_typescript'
		])
			expect(access).toMatch(new RegExp(`^theorem ${name}\\b`, 'm'));
	});
	test('no sorry, no axiom, and the kernel decides (never native code)', () => {
		for (const f of [
			'gates/proofs/lean/Ladder/Access.lean',
			'gates/proofs/lean/Ladder/AccessSpec.lean'
		])
			expect(read(f)).not.toMatch(/\bsorry\b|^\s*axiom\b|\badmit\b|native_decide|ofReduceBool/m);
		expect(read('scripts/lean-access.ts')).not.toMatch(/native_decide|sorry/);
	});
	test('the default build checks them: CI’s proofs job builds Ladder', () => {
		expect(read('gates/proofs/lean/Ladder.lean')).toMatch(/^import Ladder\.Access$/m);
		expect(read('gates/proofs/lean/lakefile.toml')).toContain('defaultTargets = ["Ladder"]');
	});
});
