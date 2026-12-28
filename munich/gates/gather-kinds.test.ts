// Places come and go with the eye. Whoever moves there is told apart from everybody else, however
// many places somebody has walked through before.
import { expect, test } from 'bun:test';
import { Matrix4 } from 'three';
import { KINDS, list, listing, Movers, unlist, WAYS } from '../engine/render/gather/movers';

test('after a long walk nobody takes the past of somebody else', () => {
	listing.on = true;
	const stays = new Movers();
	const from = new Matrix4().makeTranslation(1, 0, 0);
	const to = new Matrix4().makeTranslation(2, 0, 0);
	for (let k = 0; k < KINDS - 3; k++) {
		const comes = new Movers();
		expect(comes.kind).toBeGreaterThan(0);
		expect(comes.kind).toBeLessThan(KINDS);
		if (k % 97) continue;
		// Two with the same number in their own lists, both on the move.
		const places: number[] = [];
		for (const [a, b] of [
			[from, to],
			[to, from]
		]) {
			stays.tell(7, 3, a!.elements);
			comes.tell(7, 5, b!.elements);
			places.length = 0;
			list((_, then, now) => places.push(now[9]! - then[9]!));
		}
		expect(places).toEqual([-1 + 2, 1 - 2]);
	}
	unlist();
});

test('who is never told of answers to nobody', () => {
	expect([new Movers(false).kind, WAYS]).toEqual([0, 51]);
});
