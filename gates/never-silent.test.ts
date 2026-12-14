import { readFileSync } from 'node:fs';
import { expect, test } from 'bun:test';
import { queueFixture } from '../test/helpers/live-queue';
const { sql, add, take, expire, states, run } = queueFixture('q-never-silent');
test('Repeated expiry is visible on the board without waking a worker', async () => {
	const a = await add(1);
	for (let n = 0; n < 3; n++) await expire((await take()).id);
	expect(await take()).toBeUndefined();
	expect(await states()).toEqual(['paused']);
	const { BOARD_SQL } = await import('../api/ops/intents');
	expect((await sql(BOARD_SQL)).find((r) => r.id === a.intent).revision_state).toBe('paused');
	expect(await offered(a.intent)).toBe(false);
	expect(await sql("select kind from forge_outbox where kind='fire'")).toEqual([]);
});
const row = async (id: string) =>
	(await run('intent.list')).find((x: { id: string }) => x.id === id);
/** I-217: whether a worker is offered it, as the queue live's cloud workers and the sweep read says. */
const offered = async (id: string) =>
	(await run('intent.queue')).intents.some((x: { id: string }) => x.id === id);
const trace = async (id: string) =>
	(await run('intent.get', { intent: id })).trace as { kind: string; title: string }[];

test('an intent that needs a decision says so, and workers leave it alone', async () => {
	const i = await run('intent.create', { title: 'Needs a looser gate' });
	await run('intent.delegate', { intent: i.id, to: 'claude' });
	await run('intent.ask', { intent: i.id, question: 'May G-12 accept guideline-only text?' });
	const asked = await row(i.id);
	expect(asked.needs_decision).toBe('May G-12 accept guideline-only text?');
	expect(await offered(i.id)).toBe(false);
	const t = await trace(i.id);
	expect(t[0].kind).toBe('blocked');
	expect(t[0].title).toMatch(/G-12/);

	const { asked: open } = await run('intent.get', { intent: i.id });
	const decision = 'Yes, define a new G-12 version.';
	await run('intent.decide', { intent: i.id, decision, question: open.id });
	const decided = await row(i.id);
	expect(decided.needs_decision).toBeNull();
	expect(await offered(i.id)).toBe(true);
	expect((await trace(i.id))[0].kind).toBe('decided');
});

test('the card shows the question, live', () => {
	const ops = readFileSync('api/ops/intents.ts', 'utf8');
	expect(/BOARD_SQL = `[^`]*needs_decision/.test(ops)).toBe(true);
	const card = readFileSync('src/lib/IntentBoard.svelte', 'utf8');
	expect(card).toContain('needs_decision');
});
