// Manual handoffs follow the same dependency links as the board.
import { expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { useLocal } from '../test/helpers/local';
const { run, sql, ctx } = useLocal('gate-waits');
const move = async (intent: string, from: string, state: string) => {
	await sql('update intent set state=$2 where id=$1', [intent, from]);
	await run('intent.move', { intent, state });
};
const land = (id: string) => move(id, 'working', 'merged');
async function idea(title: string, description?: string) {
	const { id } = (await run('intent.create', { title, description })) as { id: string };
	const { name } = (await run('intent.get', { intent: id })) as { name: string };
	return { id, name };
}
const needs = (intent: string, list: { intent: string; level?: string }[]) =>
	run('intent.needs', { intent, needs: list });

test('manual assignment remains visible while links clear at their exact levels', async () => {
	const a = await idea('Code');
	const b = await idea('Deployment');
	const c = await idea('Consumer');
	await needs(c.id, [{ intent: a.id }, { intent: b.name, level: 'live' }]);
	await run('intent.delegate', { intent: c.id, to: 'claude' });
	const waits = async () => (await run('intent.waits'))[c.id];
	expect(await waits()).toBe(`${a.name}, ${b.name} (live)`);
	await land(a.id);
	await land(b.id);
	await move(b.id, 'merged', 'proposal');
	expect(await waits()).toBe(`${b.name} (live)`);
	await move(b.id, 'proposal', 'live');
	expect(await waits()).toBeUndefined();
	expect((await run('intent.get', { intent: c.id })).delegate_to).toBe('claude');
	await needs(c.id, [{ intent: (await idea('Another need')).id }]);
	await needs(c.id, []);
	expect(await waits()).toBeUndefined();
	expect(await sql('select key from forge_outbox')).toEqual([]);
});
test('intent.needs refuses an unknown intent, itself, a cycle and a landed dependent', async () => {
	const a = await idea('Cycle a');
	const b = await idea('Cycle b');
	const c = await idea('Cycle c');
	await expect(needs(a.id, [{ intent: 'I-999999' }])).rejects.toThrow(/not_found/);
	await expect(needs(a.id, [{ intent: a.name }])).rejects.toThrow(/self/);
	await needs(a.id, [{ intent: b.id }]);
	await needs(b.id, [{ intent: c.id }]);
	await expect(needs(c.id, [{ intent: a.id }])).rejects.toThrow(/cycle/);
	await land(c.id);
	await expect(needs(c.id, [])).rejects.toThrow(/landed/);
});

test('an archived need never lands: the card says so', async () => {
	const gone = await idea('Dropped');
	const left = await idea('Needs a dropped one');
	const live = await idea('Needs one on live');
	const free = await idea('Needs nothing');
	await needs(left.id, [{ intent: gone.id }]);
	await needs(live.id, [{ intent: gone.id, level: 'live' }]);
	await move(gone.id, 'idea', 'archived');
	const waits = await run('intent.waits', {});
	expect(waits[left.id]).toBe(`${gone.name} (archived)`);
	expect(waits[live.id]).toBe(`${gone.name} (archived)`);
	expect(waits).not.toHaveProperty(free.id);
	const board = readFileSync('src/lib/IntentBoard.svelte', 'utf8');
	const { BOARD_SQL } = await import('../api/ops/intents');
	const { waitText } = await import('../api/shared');
	const cards = await sql(BOARD_SQL);
	for (const id of [left.id, live.id])
		expect(waitText(cards.find((c) => c.id === id).waits)).toBe(waits[id]);
	expect(board).toContain('waits for {waitText(i.waits)}');
});

test('the schedule never relaunches an old delegation and intent.queue reports its needs', async () => {
	const need = await idea('Not landed yet');
	const waiting = await idea('Waits');
	const due = await idea('Free and due');
	await needs(waiting.id, [{ intent: need.id }]);
	for (const i of [waiting, due]) await run('intent.delegate', { intent: i.id, to: 'claude' });
	await sql(
		`UPDATE intent SET delegated_at = now() - interval '30 minutes' WHERE id = ANY($1::uuid[])`,
		[[waiting.id, due.id]]
	);
	const { keepTicks } = await import('../api/ops/actor-ticks');
	await keepTicks(ctx);
	expect(
		await sql(
			"select kind from actor_message where handled_at is null and kind in ('pipeline','nightly','intent')"
		)
	).toEqual([]);
	const q = await run('intent.queue', {});
	expect(q.intents.find((i: { id: string }) => i.id === waiting.id).needs).toEqual([need.name]);
	expect(q.pending).toContain(need.name);

	await land(need.id);
	expect(await sql('select key from forge_outbox')).toEqual([]);
	const after = await run('intent.queue', {});
	expect(after.intents.find((i: { id: string }) => i.id === waiting.id).needs).toEqual([]);
});

test("the migration turned today's description phrases into links once; the parser is gone", async () => {
	const a = await idea('Phrase a');
	const b = await idea('Phrase b');
	const c = await idea('Phrase c', `Slice 2. Needs ${a.name} and ${b.name}. Later work.`);
	const d = await idea('Phrase d', `Blocked by ${c.name}, after nothing else.`);
	const file = readdirSync('db/migrations/env').find((f) => f.endsWith('_intent_needs.sql'));
	expect(file).toBeDefined();
	const text = readFileSync(`db/migrations/env/${file}`, 'utf8');
	const once = text.slice(text.indexOf('INSERT INTO intent_need'));
	await sql(once);
	const waits = await run('intent.waits', {});
	expect(waits[c.id]).toBe(`${a.name}, ${b.name}`);
	expect(waits[d.id]).toBe(c.name);

	// After it a description is prose only: nothing parses it any more.
	for (const f of ['mods/maia/hooks/board.ts', 'api/ops/intents.ts', 'api/ops/worker.ts'])
		if (existsSync(f)) expect(readFileSync(f, 'utf8')).not.toMatch(/prerequisites|blocked by/);
});
