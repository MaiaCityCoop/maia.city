// G (I-294) An intent moves through one compare-and-set transition, declared once. Seen on main
// b51ada3 (2026-12-10): moveIntent wrote `UPDATE intent SET state = $2 WHERE id = $1` whatever the
// state was, so a CI pass that read 'working' and moved to 'merged' after a promotion had already
// taken the intent to live moved it back, and wrote a second state record; the states and their
// named sets were written out in 44 places (G-351). Now the lifecycle (api/intent-lifecycle.ts)
// is the one declaration, and a move only happens from the state its caller read.
import { expect, test } from 'bun:test';
import { ada, useBrain } from '../test/helpers/brain';

const { run, sql } = useBrain('intent-lifecycle');

const ci = async () => {
	const { getAdapters } = await import('../api/adapters');
	return { db: getAdapters().db, user: { ...ada, session: undefined, id: 'ci', name: 'CI' } };
};

async function at(title: string, state: string) {
	const i = await run('intent.create', { title });
	await sql(`UPDATE intent SET state = $2 WHERE id = $1`, [i.id, state]);
	return i.id as string;
}

const states = async (id: string) =>
	(await run('intent.get', { intent: id })).trace
		.map((t: { kind: string; title: string }) => t.kind === 'state' && t.title)
		.filter(Boolean);

test('a stale move changes nothing: an intent already live stays live', async () => {
	const id = await at('Promoted meanwhile', 'live');
	const { moveIntent } = await import('../api/ops/intent-state');
	const r = await moveIntent((await ci()) as never, id, 'working', 'merged', 'PR #1 landed');
	expect(r).toBeNull();
	expect((await run('intent.get', { intent: id })).state).toBe('live');
	expect(await states(id)).toEqual([]);
});

test('a move the caller read right happens once, and its record says so', async () => {
	const id = await at('Lands', 'working');
	const { moveIntent } = await import('../api/ops/intent-state');
	const ctx = (await ci()) as never;
	expect(await moveIntent(ctx, id, 'working', 'merged', 'PR #2 landed')).not.toBeNull();
	// A second pass that read the same 'working' finds it moved and writes nothing.
	expect(await moveIntent(ctx, id, 'working', 'merged', 'PR #2 landed')).toBeNull();
	expect(await states(id)).toEqual(['working -> merged']);
});

test('the board and the API read one declaration of the states and their sets', async () => {
	const life = await import('../api/intent-lifecycle');
	const stages = await import('../src/lib/stages');
	expect(life.STATES).toEqual([
		'idea',
		'defined',
		'working',
		'merged',
		'proposal',
		'shipping',
		'live',
		'archived'
	]);
	expect(stages.STATES).toEqual(life.STATES.filter((s) => s !== 'archived'));
	expect(life.HOLDABLE).toEqual(['idea', 'defined', 'working']);
	expect(life.DELIVERED).toEqual(['merged', 'proposal', 'shipping', 'live']);
	const { HOLDABLE } = await import('../api/intent-lifecycle');
	const { DELIVERED } = await import('../api/ops/open-work');
	expect(HOLDABLE).toBe(life.HOLDABLE);
	expect(DELIVERED).toBe(life.DELIVERED);
	// Every named set is made of declared states.
	const declared: readonly string[] = life.STATES;
	for (const set of [life.HOLDABLE, life.DELIVERED, life.IN_FLIGHT, life.OPEN])
		for (const s of set) expect(declared).toContain(s);
});
