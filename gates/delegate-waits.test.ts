// Manual handoffs follow the same dependency links as the board.
import { beforeAll, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { liveRelease } from '../test/helpers/live-release';
const { run, sql, ctx, start, activate, signature } = liveRelease('gate-waits');
beforeAll(activate);
const nameOf = async (intent: string): Promise<string> =>
	(await run('intent.get', { intent })).name;
const dispatches = () => sql('select key from forge_outbox order by key');
async function idea(title: string, description?: string) {
	const { id } = (await run('intent.create', { title, description })) as { id: string };
	return { id, name: await nameOf(id) };
}
const needs = (intent: string, list: { intent: string; level?: string }[]) =>
	run('intent.needs', { intent, needs: list });

test('manual assignment remains visible while links clear at their exact levels', async () => {
	const a = await start('c');
	const before = await dispatches();
	const code = await nameOf(a.id);
	const c = await idea('Consumer');
	const blocked = await idea('Unverified');
	await needs(c.id, [{ intent: a.id }, { intent: blocked.name, level: 'live' }]);
	await run('intent.delegate', { intent: c.id, to: 'claude' });
	const waits = async () => (await run('intent.waits'))[c.id];
	expect(await waits()).toBe(`${code}, ${blocked.name} (live)`);
	await a.finish();
	expect(await waits()).toBe(`${blocked.name} (live)`);
	expect(await dispatches()).toEqual(before);
	const b = await start('d');
	const deployment = await nameOf(b.id);
	const sent = await dispatches();
	await needs(c.id, [{ intent: a.id }, { intent: deployment, level: 'live' }]);
	expect(await waits()).toBe(`${deployment} (live)`);
	await b.finish();
	await b.attest();
	expect(await waits()).toBe(`${deployment} (live)`);
	await run('release.sign', await signature());
	expect(await waits()).toBe(`${deployment} (live)`);
	await b.observe();
	await expect(needs(b.id, [])).rejects.toThrow('revision_pinned');
	expect(await waits()).toBeUndefined();
	expect((await run('intent.get', { intent: c.id })).delegate_to).toBe('claude');
	await needs(c.id, [{ intent: (await idea('Another need')).id }]);
	await needs(c.id, []);
	expect(await waits()).toBeUndefined();
	expect(await dispatches()).toEqual(sent);
});
test('intent.needs refuses an unknown intent, itself, a cycle and an archived dependent', async () => {
	const a = await idea('Cycle a');
	const b = await idea('Cycle b');
	const c = await idea('Cycle c');
	await expect(needs(a.id, [{ intent: 'I-999999' }])).rejects.toThrow(/not_found/);
	await expect(needs(a.id, [{ intent: a.name }])).rejects.toThrow(/self/);
	await needs(a.id, [{ intent: b.id }]);
	await needs(b.id, [{ intent: c.id }]);
	await expect(needs(c.id, [{ intent: a.id }])).rejects.toThrow(/cycle/);
	await run('intent.move', { intent: c.id, state: 'archived' });
	await expect(needs(c.id, [])).rejects.toThrow(/landed/);
});

test('an archived need never lands: the card says so', async () => {
	const gone = await idea('Dropped');
	const left = await idea('Needs a dropped one');
	const live = await idea('Needs one on live');
	const free = await idea('Needs nothing');
	await needs(left.id, [{ intent: gone.id }]);
	await needs(live.id, [{ intent: gone.id, level: 'live' }]);
	await run('intent.move', { intent: gone.id, state: 'archived' });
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
	const job = await start('e');
	const need = { id: job.id, name: await nameOf(job.id) };
	const sent = await dispatches();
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

	await job.finish();
	expect(await dispatches()).toEqual(sent);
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
