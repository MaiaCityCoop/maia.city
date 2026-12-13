import { expect, test } from 'bun:test';
import { queueFixture } from '../test/helpers/live-queue';
const { add, take, prepare, states } = queueFixture('q-red-revert');
test('Repair requires fresh dependency review', async () => {
	const a = await add(1);
	const blocked = await add(2, [a.id]);
	await (await prepare((await take()).id)).finish(false);
	const fixed = await add(3, [], a.intent);
	expect(fixed.id).not.toBe(a.id);
	const next = await take();
	expect(next.members).toEqual([fixed.id]);
	await (await prepare(next.id)).finish(true);
	expect(await take()).toBeUndefined();
	expect(await states()).toEqual(['superseded', 'ready', 'verified']);
	const reviewed = await add(4, [fixed.id], blocked.intent);
	expect((await take()).members).toEqual([reviewed.id]);
});
