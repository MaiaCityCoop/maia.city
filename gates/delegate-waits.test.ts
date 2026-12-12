// G (I-260) A delegated intent's worker starts only once the intents it needs have landed.
// 2026-12-10: delegating started a cloud worker at once even when the intent needed unlanded ones,
// so dependent slices could not be delegated together; and what came first was a phrase in the
// description ("needs I-x", I-152). Samuel, same day: make it a real relation. Now:
//   - intent.needs links an intent to the intents it needs, each at level 'merged' (its code is on
//     main) or 'live' (it runs on live); it refuses an unknown intent, the intent itself, a cycle;
//   - one function answers what an intent still waits for; an archived need never lands;
//   - a delegation to Claude that waits for nothing starts its worker at once; one that waits starts
//     nothing and says so ("Waits for I-x"), and starts once when its last need reaches its level;
//   - intent.queue and the board's card
//     read the same answer;
//   - a migration turned today's description phrases into links once, and the phrase parser is gone.
import { afterEach, beforeAll, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { Fire } from '../api/cloud-worker';
import type { User } from '../api/identity';
import { useLocal } from '../test/helpers/local';

const admin: User = { id: 'u-waits', name: 'Ada', role: 'admin', liveRole: 'admin', agent: false };
const { run, sql, ctx } = useLocal('gate-waits', { as: admin });
let move: (id: string, from: string, to: string) => Promise<unknown>;
let setFire: (f: Fire | null) => void = () => {};

const fired: string[] = [];
const fire: Fire = async (text) => void fired.push(text);

beforeAll(async () => {
	({ setFire } = await import('../api/cloud-worker'));
	const { moveIntent } = await import('../api/ops/intents');
	// The one place every state change goes through: state.merge, the release and intent.move alike.
	move = async (id, from, to) => {
		await sql(`UPDATE intent SET state = $2 WHERE id = $1`, [id, from]);
		return moveIntent(ctx, id, from, to, 'moved in the test');
	};
});
afterEach(async () => {
	fired.length = 0;
	setFire(null);
	await sql('DELETE FROM forge_outbox');
});

const land = (id: string) => move(id, 'working', 'merged');
async function idea(title: string, description?: string) {
	const { id } = (await run('intent.create', { title, description })) as { id: string };
	const { name } = (await run('intent.get', { intent: id })) as { name: string };
	return { id, name };
}
const titles = async (id: string) =>
	((await run('intent.get', { intent: id })) as { trace: { title: string }[] }).trace.map(
		(t) => t.title
	);
const firedFor = (name: string) => fired.filter((t) => t.includes(`${name} `)).length;
const needs = (intent: string, list: { intent: string; level?: string }[]) =>
	run('intent.needs', { intent, needs: list });

test('a delegation that waits for nothing starts its worker at once', async () => {
	setFire(fire);
	const free = await idea('Nothing first');
	await run('intent.delegate', { intent: free.id, to: 'claude' });
	expect(firedFor(free.name)).toBe(1);

	const done = await idea('Already landed');
	await land(done.id);
	const after = await idea('After a landed one');
	await needs(after.id, [{ intent: done.name }]);
	await run('intent.delegate', { intent: after.id, to: 'claude' });
	expect(firedFor(after.name)).toBe(1);
});

test('a delegation needing unlanded intents waits, says so, and starts once when the last lands', async () => {
	setFire(fire);
	const a = await idea('First slice');
	const b = await idea('Second slice');
	const c = await idea('Third slice');
	await needs(c.id, [{ intent: a.id }, { intent: b.name }]);
	await run('intent.delegate', { intent: c.id, to: 'claude' });
	expect(firedFor(c.name)).toBe(0);
	expect(await titles(c.id)).toContain(
		`Waits for ${a.name}, ${b.name}: its worker starts when they land`
	);

	await land(a.id);
	expect(firedFor(c.name)).toBe(0);
	await land(b.id);
	expect(firedFor(c.name)).toBe(1);
	expect(await titles(c.id)).toContain(`Cloud worker started for ${c.name}: live fired its task`);

	// Going further, or another intent landing, never starts it twice.
	await move(b.id, 'merged', 'live');
	const other = await idea('Unrelated');
	await land(other.id);
	expect(firedFor(c.name)).toBe(1);
});

test("a 'live' need is met only on live", async () => {
	setFire(fire);
	const workflow = await idea('Its replacement');
	const retire = await idea('Retire the old workflow');
	await needs(retire.id, [{ intent: workflow.id, level: 'live' }]);
	await run('intent.delegate', { intent: retire.id, to: 'claude' });
	expect(await titles(retire.id)).toContain(
		`Waits for ${workflow.name} (live): its worker starts when they land`
	);
	await land(workflow.id);
	await move(workflow.id, 'merged', 'proposal');
	expect(firedFor(retire.name)).toBe(0);
	await move(workflow.id, 'proposal', 'live');
	expect(firedFor(retire.name)).toBe(1);
});

test('a waiting intent taken back or claimed meanwhile is not started; dropping its last need starts it', async () => {
	setFire(fire);
	const a = await idea('Needed by three');
	const back = await idea('Taken back');
	const held = await idea('Claimed by hand');
	const freed = await idea('Its need dropped');
	for (const i of [back, held, freed]) {
		await needs(i.id, [{ intent: a.id }]);
		await run('intent.delegate', { intent: i.id, to: 'claude' });
	}
	await run('intent.delegate', { intent: back.id, to: null });
	await run('intent.claim', { intent: held.id });
	await needs(freed.id, []);
	expect(firedFor(freed.name)).toBe(1);
	await land(a.id);
	expect(firedFor(back.name)).toBe(0);
	expect(firedFor(held.name)).toBe(0);
	expect(firedFor(freed.name)).toBe(1);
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
	setFire(fire);
	const need = await idea('Not landed yet');
	const waiting = await idea('Waits');
	const due = await idea('Free and due');
	await needs(waiting.id, [{ intent: need.id }]);
	for (const i of [waiting, due]) await run('intent.delegate', { intent: i.id, to: 'claude' });
	// Fired (or not) half an hour ago, and still no PR.
	await sql(
		`UPDATE intent SET delegated_at = now() - interval '30 minutes' WHERE id = ANY($1::uuid[])`,
		[[waiting.id, due.id]]
	);
	await sql(`UPDATE forge_outbox SET sent_at = now() - interval '30 minutes'`);
	fired.length = 0;
	const { keepTicks } = await import('../api/ops/actor-ticks');
	await keepTicks(ctx);
	expect(
		await sql(
			"select kind from actor_message where handled_at is null and kind in ('pipeline','nightly','intent')"
		)
	).toEqual([]);
	expect(fired).toEqual([]);
	const q = await run('intent.queue', {});
	expect(q.intents.find((i: { id: string }) => i.id === waiting.id).needs).toEqual([need.name]);
	expect(q.pending).toContain(need.name);

	fired.length = 0;
	await land(need.id);
	expect(fired.some((t) => t.includes(waiting.id))).toBe(true);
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
