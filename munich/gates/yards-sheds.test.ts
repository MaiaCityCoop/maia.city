// Sheds and garages of the yards stand with their back to a wall and their doors to the open, never
// in the middle, never in one another, and leave a way wide enough for two to pass before them.
import { expect, test } from 'bun:test';
import type { Pt } from '../city/geo';
import { BEFORE, GAP, inside, over, WORDS } from '../bake/ways/sheds';
import { Walls } from '../city/outlines';
import { openPassages } from '../engine/landmarks/passages';
import { onWay, waysIn } from '../engine/yards/plan';
import { asset, ground, outlines } from './read';

const { arrays } = asset('buildings');
const { list } = outlines();
openPassages(list);
const walls = new Walls(list);
const words = arrays.sheds as Int32Array;
const sheds = Array.from({ length: words.length / WORDS }, (_, i) => {
	const n = (k: number) => words[i * WORDS + k]! / 100;
	const turn = words[i * WORDS + 3]! / 1000;
	const at: Pt = [n(0), n(1)];
	const out: Pt = [-Math.sin(turn), Math.cos(turn)];
	return { at, n: out, half: [n(4) / 2, n(5) / 2] as Pt, garage: words[i * WORDS + 7] === 1 };
});
type Shed = (typeof sheds)[number];
const inHouse = (p: Pt) => walls.blocks(...p, 0);
const place = ({ at }: Shed) => at.map(Math.round).join(' ');
const from = ({ at, n }: Shed, v: number, u = 0): Pt => [
	at[0] + n[0] * v - n[1] * u,
	at[1] + n[1] * v + n[0] * u
];

test('every shed has a wall at its back', () => {
	expect(sheds.length).toBeGreaterThan(1000);
	const loose = sheds.filter(
		(s) => ![0, -0.5, 0.5].some((u) => inHouse(from(s, -s.half[1] - GAP - 0.25, u * s.half[0])))
	);
	console.log(`sheds: ${sheds.length}, ${loose.length} without a wall behind them`);
	expect(loose.map(place)).toEqual([]);
});

test('before its doors stays a way, for a garage as long as a car needs to turn in', () => {
	const shut = sheds.filter((s) => {
		const far = s.garage ? BEFORE.garage : BEFORE.shed;
		return [0.4, 1.2, far].some((v) =>
			[-0.8, 0, 0.8].some((u) => {
				const p = from(s, s.half[1] + v, u * s.half[0]);
				return inHouse(p) || sheds.some((o) => o !== s && inside(o, p));
			})
		);
	});
	expect(shut.map(place)).toEqual([]);
});

test('no shed stands in a house, in another shed, in a tree or in a gateway', () => {
	const ways = waysIn(arrays, ground());
	const trees = arrays.yardTrees as Int32Array;
	const wrong = sheds.filter((s) => {
		const near = (p: Pt, far: number) => Math.hypot(p[0] - s.at[0], p[1] - s.at[1]) < far;
		if ([...over(s)].some((p) => inHouse(p))) return true;
		if (sheds.some((o) => o !== s && near(o.at, 15) && [...over(s)].some((p) => inside(o, p))))
			return true;
		for (let i = 0; i < trees.length; i += 2) {
			const at: Pt = [trees[i]! / 100, trees[i + 1]! / 100];
			if (near(at, 8) && inside(s, at, 0.3)) return true;
		}
		return ways.some((w) => {
			if (!near([w.from[0], w.from[1]], w.length + 12)) return false;
			return [...over(s)].some((p) => {
				const [t, off] = onWay(w, ...p);
				return t > -1 && t < w.length + 1 && Math.abs(off) < w.wide / 2;
			});
		});
	});
	expect(wrong.map(place)).toEqual([]);
});
