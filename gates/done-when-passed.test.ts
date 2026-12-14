import { verifyGate } from '../test/helpers/verified-gate';
// G (I-487) A check this commit passed looks passed: the same green checkmark as a finished todo,
// before its release is live too. Samuel, 2026-12-14, on I-480: 'passed, checks changed since'
// stood beside two checks that intent brings and that had passed exactly so. A pass of a version
// replaced since is never called a pass, and the page's progress number counts what the list shows.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { IntentChecks } from '../api/shared';
import { passes, type Proof, STATE_WORD, stateOf } from '../src/lib/done-when';
import { countsOf } from '../src/lib/progress';
import { activeGate, seedGateChanges } from '../test/helpers/active-gate';
import { b64, gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const { run, sql, ctx, actors } = useLocal('done-when-passed');

type Detail = { gates: Proof[]; todos: { done: boolean }[]; checks: IntentChecks };
const get = (id: string) => run('intent.get', { intent: id }) as Promise<Detail>;
const own = (d: Detail) => d.gates.filter((g) => g.required);

test('a check the intent brings passed in verification: passed, before and after its release', async () => {
	const path = 'gates/dw-passed.test.ts';
	const v1 = await activeGate(actors.admin, gateDef(path, { title: 'Brought' }));
	const { id } = await run('intent.create', { title: 'Brings a check' });
	await run('intent.require', { intent: id, gate: v1.id });
	// The intent changes the check: its version comes into force only with the release.
	const v2 = (await run('gate.define', {
		...gateDef(path, { title: 'Brought', source: { base64: b64('// a better check') } }),
		id: v1.id,
		intent: id
	})) as { id: string; def_hash: string };
	expect(v2.def_hash).not.toBe(v1.def_hash);

	await verifyGate(ctx, id, { id: v1.id, def_hash: v2.def_hash });
	// Until the release is live, live's word for the version in force is not given: the stream
	// moved on, as on I-480, and `pass` stays empty for every check.
	await sql('UPDATE delivery.stream SET runner=$1', ['0'.repeat(40)]);
	let d = await get(id);
	const [g] = own(d);
	expect(g.pass).not.toBe(true);
	expect(d.checks.own).toMatchObject([{ gate: v1.id, passed: true, current: true }]);
	expect(stateOf(g, d.checks)).toBe('passed');
	expect(STATE_WORD.passed).toBe('Passed');
	// The progress number counts the pass the list shows.
	expect(countsOf(d)).toMatchObject({ gates: 1, green: 1 });

	// The release is live: the same version is now the one in force, and still passed.
	await seedGateChanges(actors.admin, id);
	d = await get(id);
	expect(d.checks.own).toMatchObject([{ gate: v1.id, passed: true, current: true }]);
	expect(stateOf(own(d)[0], d.checks)).toBe('passed');
	expect(countsOf(d).green).toBe(1);
});

test('a pass of a version replaced since needs a new check, and is not counted', async () => {
	const path = 'gates/dw-replaced.test.ts';
	const v1 = await activeGate(actors.admin, gateDef(path, { title: 'Replaced' }));
	const { id } = await run('intent.create', { title: 'Old pass' });
	await run('intent.require', { intent: id, gate: v1.id });
	await run('gate.define', {
		...gateDef(path, { title: 'Replaced', source: { base64: b64('// the version now') } }),
		id: v1.id,
		intent: id
	});
	// The older version ran and passed; the intent proposes another one now.
	await verifyGate(ctx, id, v1);
	await sql('UPDATE delivery.stream SET runner=$1', ['0'.repeat(40)]);
	const d = await get(id);
	const [g] = own(d);
	expect(d.checks.own).toMatchObject([{ gate: v1.id, passed: true, current: false }]);
	expect(stateOf(g, d.checks)).toBe('outdated');
	expect(STATE_WORD.outdated).toBe('Needs a new check');
	expect(passes(g, d.checks)).toBe(false);
	expect(countsOf(d).green).toBe(0);
	// An answer stored before the flag existed proves no pass either.
	const stored = { ...d.checks, own: d.checks.own.map(({ current: _, ...r }) => r) };
	expect(stateOf({ ...g, pass: null }, stored)).toBe('outdated');
});

test('the page draws a pass as a checkmark in the circle a done todo has, and says it in words', () => {
	const src = readFileSync(new URL('../src/lib/DoneWhen.svelte', import.meta.url), 'utf8');
	const proof = src.slice(
		src.indexOf('{#snippet proof('),
		src.indexOf('{/snippet}', src.indexOf('{#snippet proof('))
	);
	expect(proof).toContain('class="mark radius-circle"');
	// The mark has the size and shape of a todo's box, not the small ring it was.
	expect(src).toMatch(/\.box,\s*\.mark \{\s*flex: none;\s*width: 1\.1rem;\s*height: 1\.1rem;/);
	expect(src).not.toMatch(/\.mark \{\s*width: 0\.7rem/);
	expect(proof).toMatch(/state === 'passed' \? 'check' : 'x'/);
	expect(proof).toContain('{STATE_WORD[state]}');
	expect(src).toContain('doneWhen(intent.todos, intent.gates, checks)');
});
