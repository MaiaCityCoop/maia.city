// People who pass for people, on the grown body: what a crowd wears, how bodies differ, that faces
// have relief and clothes lie over what is under them, and what one person may cost at each
// distance. What stands here asks how the grown body is made; the measured one, whose chin, hips
// and hair are elsewhere, answers the same questions in people-look-measured.test.ts.
import './folk/grown';
import { expect, test } from 'bun:test';
import type { Packed } from '../engine/people/library';
import {
	asksOfClothes,
	asksOfCrowds,
	asksOfFalls,
	asksOfWays,
	made,
	reach,
	shoeUnder
} from './folk/look';

asksOfCrowds();
asksOfClothes();
asksOfFalls();
asksOfWays();

test('a face has a nose, brows, eye sockets, lips and a chin, and no two are the same', () => {
	const faces = [0, 1, 2, 3, 4, 5, 6].map((i) => made(i ? `head-${i}` : 'head', 'closest'));
	const front = (m: Packed, x: number, y: number) => reach(m, y, 0, [x, 0]);
	for (const m of faces) {
		const nose = front(m, 0, 1.623);
		const cheek = front(m, 0.04, 1.623);
		expect(nose - cheek).toBeGreaterThan(0.024);
		expect(front(m, 0.0305, 1.676) - front(m, 0.0305, 1.665)).toBeGreaterThan(0.0015);
		expect(front(m, 0, 1.585) - front(m, 0, 1.574)).toBeGreaterThan(0.002);
		expect(front(m, 0, 1.557) - front(m, 0, 1.535)).toBeGreaterThan(0.01);
	}
	for (let i = 0; i < faces.length; i++)
		for (let j = 0; j < i; j++) {
			const apart = [1.557, 1.585, 1.604, 1.623, 1.64, 1.676].flatMap((y) =>
				[0, 0.6, 1.2].map((a) =>
					Math.abs(reach(faces[i]!, y, a, [0, 0]) - reach(faces[j]!, y, a, [0, 0]))
				)
			);
			expect(Math.max(...apart)).toBeGreaterThan(0.0015);
		}
});

test('shirts and jackets drop straight from the chest: no corset, no bell at the hip', () => {
	for (const cut of ['shirt', 'jacket', 'shirt-w', 'jacket-w']) {
		const cloth = made(cut, 'closest');
		const sides = [Math.PI / 2, Math.PI * 1.5];
		const wide = (y: number) =>
			sides.map((a) => reach(cloth, y, a, [0, 0.006])).reduce((a, b) => a + b, 0);
		const [chest, waist, hip] = [wide(1.29), wide(1.1), wide(0.9)];
		expect([cut, waist / chest > (cut.endsWith('w') ? 0.93 : 0.96)]).toEqual([cut, true]);
		expect([cut, hip / chest < (cut.endsWith('w') ? 1.17 : 1.09)]).toEqual([cut, true]);
		expect([cut, hip / waist < 1.2]).toEqual([cut, true]);
	}
});

test('parted hair falls to both sides of a face, never across an eye', () => {
	const { data } = made('hair-long', 'closest');
	expect(data.length).toBeGreaterThan(0);
	for (const name of ['hair-long', 'hair-long-1', 'hair-long-2', 'hair-long-3', 'hair-beanie'])
		for (const fine of [true, 'closest'] as const) {
			const m = made(name, fine).data;
			let across = 0;
			for (let i = 0; i < m.length; i += 8)
				if (Math.floor(m[i + 4]!) === 1 && Math.abs(m[i]!) < 0.05 && m[i + 2]! < -0.06)
					if (m[i + 1]! < 1.69) across++;
			expect([name, fine, across]).toEqual([name, fine, 0]);
		}
});

test('trousers lie on the shoe and hair grows down before the ear', () => {
	for (const name of ['trousers', 'trousers-w'])
		for (const fine of [true, 'closest'] as const) {
			const { data } = made(name, fine);
			// The lowest point of the hem in front, and how high the shoe is right under it.
			let hem = [0, 1, 0];
			for (let i = 0; i < data.length; i += 8) {
				const at = [data[i]!, data[i + 1]!, data[i + 2]!];
				const front = at[2]! < -0.02 && Math.abs(Math.abs(at[0]!) - 0.09) < 0.025;
				if (Math.floor(data[i + 4]!) === 3 && front && at[1]! < hem[1]!) hem = at;
			}
			const gap = hem[1]! - shoeUnder(data, hem[0]!, hem[2]!);
			expect([name, fine, gap < 0.015, gap > -0.02]).toEqual([name, fine, true, true]);
		}
	const { data } = made('hair-short', 'closest');
	let burn = 1.7;
	for (let i = 0; i < data.length; i += 8) {
		const [x, y, z] = [Math.abs(data[i]!), data[i + 1]!, data[i + 2]!];
		if (x > 0.06 && z < -0.008 && z > -0.045) burn = Math.min(burn, y);
	}
	expect(burn).toBeLessThan(1.65);
});
