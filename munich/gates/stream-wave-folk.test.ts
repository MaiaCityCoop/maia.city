// Everybody at the wave in a small city: their bodies lie on the card without the finest model, which
// comes for the few one stands before and goes again. What one sees stays the same, point by point.
import { expect, test } from 'bun:test';
import { bodies, bodyOf } from '../engine/play/surf/scene/bodies';
import { Figures } from '../engine/play/surf/look/figures';
import { type Store, stored } from '../engine/play/surf/look/store';
import { made } from '../engine/render/queue';

const models = made(bodies());
const whole = stored(models);
const plain = stored(models, 1);
/** A corner of a triangle, as the card reads it. */
const at = (it: Store, row: number, lod: number, i: number) => {
	const { start, lists } = it.figures[row]!;
	const p = (start + lists[lod]![i]!) * 4;
	return [it.place, it.normal, it.bones, it.shares, it.rest].flatMap((a) => [...a.slice(p, p + 4)]);
};
const bytes = ({ place, normal, bones, shares, rest }: Store) =>
	[place, normal, bones, shares, rest].reduce((sum, a) => sum + a.byteLength, 0);

test('without the finest model the same triangles stand on a third of the bytes', () => {
	expect(bytes(plain)).toBeLessThan(bytes(whole) / 3);
	for (const row of [0, 13, 25, models.length - 3])
		for (const lod of [1, 2]) {
			const n = whole.figures[row]!.lists[lod]!.length;
			expect(plain.figures[row]!.lists[lod]!.length).toBe(n);
			for (let i = 0; i < n; i += 97)
				expect(at(plain, row, lod, i)).toEqual(at(whole, row, lod, i));
		}
});

test('whoever has no finest model there is drawn as the next one', () => {
	const { lists } = plain.figures[0]!;
	expect(lists[0]).toEqual(lists[1]!);
	// The beam and the board are a handful of points: they stay as they are.
	const last = models.length - 1;
	expect(plain.figures[last]!.lists[0]!.length).toBe(whole.figures[last]!.lists[0]!.length);
});

test('one body grown alone is the very one that stood in the row', () => {
	for (const row of [2, 21, 30]) {
		const one = stored([bodyOf(row)], 0, row);
		const n = whole.figures[row]!.lists[0]!.length;
		expect(one.figures[0]!.lists[0]!.length).toBe(n);
		for (let i = 0; i < n; i += 331) expect(at(one, 0, 0, i)).toEqual(at(whole, row, 0, i));
	}
});

/** A camera before somebody at the wave, as far away as told. */
const settled = () => new Promise((done) => setTimeout(done));
test('whoever one stands before is grown with every finger, a few at a time, and goes again', async () => {
	const asked: number[] = [];
	const figures = new Figures(plain, 3, async (row) => {
		asked.push(row);
		return stored([bodyOf(row)], 0, row);
	});
	const looks = async (rows: readonly number[]) => {
		for (let i = 0; i < figures.count; i++) figures.show(i, rows.includes(i) ? 0 : 1);
		for (let k = 0; k < 8; k++) {
			for (let i = 0; i < figures.count; i++) figures.show(i, rows.includes(i) ? 0 : 1);
			figures.done();
			await settled();
		}
		const near: number[] = [];
		figures.object.traverse((it) => {
			if (it.name === 'surfer close by' && it.visible) near.push(it.id);
		});
		return near.length;
	};
	const far = figures.object.children.length;
	expect(await looks([])).toBe(0);
	const all = figures.seen;
	expect(await looks([2, 21])).toBe(2);
	// They are out of the common list now, and not drawn twice.
	expect(figures.seen).toBeLessThan(all);
	expect(await looks([30, 31])).toBe(2);
	expect(await looks([])).toBe(0);
	expect(figures.seen).toBe(all);
	expect(new Set(asked).size).toBe(asked.length);
	const kept: string[] = [];
	figures.object.traverse((it) => void (it.name === 'surfer close by' && kept.push(it.name)));
	expect(kept.length).toBe(3);
	figures.dispose();
	expect(figures.object.children.length).toBe(far);
});
