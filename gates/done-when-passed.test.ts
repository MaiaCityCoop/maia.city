import { verifyGate } from '../test/helpers/verified-gate';
// G (I-487) A check this commit passed looks passed: the same green checkmark as a finished todo,
// before its release is live too. Samuel, 2026-12-14, on I-480: 'passed, checks changed since'
// stood beside two checks that intent brings and that had passed exactly so. Live gives one word,
// `pass`, for exactly the version in question; the page's list, its number and the board's count
// all read it, and a pass of any other version is never called a pass.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import type { IntentChecks } from '../api/shared';
import { type Proof, STATE_WORD, stateOf } from '../src/lib/done-when';
import { countsOf } from '../src/lib/progress';
import { activeGate, seedGateChanges } from '../test/helpers/active-gate';
import { b64, gateDef } from '../test/helpers/fixtures';
import { useLocal } from '../test/helpers/local';

const { run, sql, ctx, actors } = useLocal('done-when-passed');

type Detail = { gates: Proof[]; todos: { done: boolean }[]; checks: IntentChecks };
type Counts = { gates: number; green: number; todos: number; done: number };

/** The one gate's state on the page, after checking that the page and the board count alike. */
async function seen(id: string) {
	const d = (await run('intent.get', { intent: id })) as Detail;
	const board = ((await run('intent.progress')) as Record<string, Counts>)[id];
	expect(countsOf(d)).toEqual(board);
	const [g] = d.gates.filter((x) => x.required);
	return { state: stateOf(g, d.checks), green: board.green };
}
/** Another policy is signed after verification, as on I-480: the stream moved on. */
const streamMoves = () => sql('UPDATE delivery.stream SET runner=$1', ['0'.repeat(40)]);
/** The stream verifyGate verifies on (it keeps the runner of a stream that is already there). */
const streamBack = () => sql('UPDATE delivery.stream SET runner=$1', ['f'.repeat(40)]);

async function changing(title: string, base: Record<string, unknown> = {}) {
	const path = `gates/${title}.test.ts`;
	const v1 = await activeGate(actors.admin, gateDef(path, { title, ...base }));
	const { id } = await run('intent.create', { title });
	await run('intent.require', { intent: id, gate: v1.id });
	const propose = (more: Record<string, unknown>, intent = id) =>
		run('gate.define', {
			...gateDef(path, { title, ...base, ...more }),
			id: v1.id,
			intent
		}) as Promise<{ id: string; def_hash: string }>;
	return { v1, id, propose };
}

test('a check the intent changes passed in verification: passed, before and after its release', async () => {
	const { v1, id, propose } = await changing('dw-passed');
	const v2 = await propose({ source: { base64: b64('// a better check') } });
	expect(v2.def_hash).not.toBe(v1.def_hash);
	await verifyGate(ctx, id, { id: v1.id, def_hash: v2.def_hash });
	await streamMoves();
	expect(await seen(id)).toEqual({ state: 'passed', green: 1 });
	expect(STATE_WORD.passed).toBe('Passed');
	// The release is live: the same version is now the one in force, and still passed.
	await seedGateChanges(actors.admin, id);
	expect(await seen(id)).toEqual({ state: 'passed', green: 1 });
});

test('once another version replaced its own, the intent passes the check in force like anyone', async () => {
	const { v1, id, propose } = await changing('dw-replaced');
	await propose({ source: { base64: b64('// mine') } });
	await seedGateChanges(actors.admin, id);
	const { id: other } = await run('intent.create', { title: 'Next version' });
	const v3 = await propose({ source: { base64: b64('// theirs, later') } }, other);
	await seedGateChanges(actors.admin, other);
	await streamBack();
	await verifyGate(ctx, id, { id: v1.id, def_hash: v3.def_hash });
	expect(await seen(id)).toEqual({ state: 'passed', green: 1 });
	// The check in force needs the stream it was verified on, whoever changed it once.
	await streamMoves();
	expect(await seen(id)).toEqual({ state: 'outdated', green: 0 });
});

test('a pass of another version than the one in question is never a pass', async () => {
	// The older version ran and passed; the intent proposes another one now.
	const older = await changing('dw-older');
	await older.propose({ source: { base64: b64('// the version now') } });
	await verifyGate(ctx, older.id, older.v1);
	expect(await seen(older.id)).toEqual({ state: 'outdated', green: 0 });
	expect(STATE_WORD.outdated).toBe('Needs a new check');

	// Two versions that differ in their tolerance only are two versions.
	const loose = await changing('dw-tolerance', { tolerance: 0.05 });
	await loose.propose({ tolerance: 0 });
	await verifyGate(ctx, loose.id, loose.v1);
	expect(await seen(loose.id)).toEqual({ state: 'outdated', green: 0 });

	// A check the intent retires has no version in question, before or after the release.
	const gone = await changing('dw-retired');
	await run('gate.retire', { id: gone.v1.id, intent: gone.id });
	await verifyGate(ctx, gone.id, gone.v1);
	expect((await seen(gone.id)).green).toBe(0);
	await seedGateChanges(actors.admin, gone.id);
	expect((await seen(gone.id)).green).toBe(0);

	// Another intent's proposal is not this intent's: the version in force is in question.
	const theirs = await changing('dw-theirs');
	const { id: other } = await run('intent.create', { title: 'Someone else' });
	const v2 = await theirs.propose({ source: { base64: b64('// theirs') } }, other);
	await verifyGate(ctx, theirs.id, { id: theirs.v1.id, def_hash: v2.def_hash });
	expect((await seen(theirs.id)).green).toBe(0);
});

test('its own applied version, then another intent retires the check: no longer passed', async () => {
	const { v1, id, propose } = await changing('dw-retired-later');
	const v2 = await propose({ source: { base64: b64('// mine, released') } });
	await verifyGate(ctx, id, { id: v1.id, def_hash: v2.def_hash });
	await seedGateChanges(actors.admin, id);
	await streamMoves();
	expect(await seen(id)).toEqual({ state: 'passed', green: 1 });
	// The retired gate keeps v2 as its def_hash: only the retired guard stops the own-version pass.
	const { id: other } = await run('intent.create', { title: 'Retires it' });
	await run('gate.retire', { id: v1.id, intent: other });
	await seedGateChanges(actors.admin, other);
	expect(await seen(id)).toEqual({ state: 'retired', green: 0 });
	expect(STATE_WORD.retired).toBe('Retired, no longer checked');
});

test('a check in force counts only for the stream it was verified on', async () => {
	const { v1, id } = await changing('dw-in-force');
	await streamBack();
	await verifyGate(ctx, id, v1);
	expect(await seen(id)).toEqual({ state: 'passed', green: 1 });
	await streamMoves();
	expect((await seen(id)).green).toBe(0);
});

test('a check in force counts only for the policy it was verified on, also on the same runner', async () => {
	const { v1, id } = await changing('dw-policy');
	await streamBack();
	await verifyGate(ctx, id, v1);
	expect(await seen(id)).toEqual({ state: 'passed', green: 1 });
	// Another policy is signed on the same runner: verifying another check moves only the policy.
	const next = await changing('dw-policy-next');
	await verifyGate(ctx, next.id, next.v1);
	const [{ runner }] = await sql('SELECT runner FROM delivery.stream');
	expect(runner).toBe('f'.repeat(40));
	expect(await seen(id)).toEqual({ state: 'outdated', green: 0 });
});

test('the page draws a pass as a checkmark in the circle a done todo has, and says it in words', () => {
	const src = readFileSync(new URL('../src/lib/DoneWhen.svelte', import.meta.url), 'utf8');
	const at = src.indexOf('{#snippet proof(');
	const proof = src.slice(at, src.indexOf('{/snippet}', at));
	expect(proof).toContain('class="mark radius-circle"');
	// The mark has the size and shape of a todo's box, not the small ring it was.
	expect(src).toMatch(/\.box,\s*\.mark \{\s*flex: none;\s*width: 1\.1rem;\s*height: 1\.1rem;/);
	expect(src).not.toMatch(/\.mark \{\s*width: 0\.7rem/);
	expect(proof).toMatch(/state === 'passed' \? 'check' : 'x'/);
	expect(proof).toContain('{STATE_WORD[state]}');
});
