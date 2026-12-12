import { expect, test } from 'bun:test';
import { queueFixture } from '../test/helpers/live-queue';
const { sql, add, take, prepare, states } = queueFixture('q-queued');
test('Only unrelated ready work advances past a failed prerequisite', async () => {
	const a = await add(1);
	await add(2, [a.id]);
	const first = await take();
	expect(first.members).toEqual([a.id]);
	expect(await take()).toBeUndefined();
	const b = await add(3);
	await (await prepare(first.id)).finish(false);
	expect(await states()).toEqual(['failed', 'ready', 'ready']);
	expect((await take()).members).toEqual([b.id]);
	const { BOARD_SQL } = await import('../api/ops/intents');
	const rows = await sql(BOARD_SQL);
	expect(rows.find((r) => r.id === a.intent).revision_state).toBe('failed');
	expect(rows.find((r) => r.id === b.intent).revision_state).toBe('checking');
});
