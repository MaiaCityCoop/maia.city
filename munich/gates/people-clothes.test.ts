// Clothes of the measured body by the ruler: no hole at an armpit, cloth outside the skin and close
// on the shoulders, straps on the cloth and not in it, folds that come from joints, a street in
// quiet colours, and what a piece may cost.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { chance } from '../engine/people/random';
import { FOLDS } from '../engine/people/look/folds';
import { bodyShown, givePeople, measuredFolds, showBody } from '../engine/people/measured';
import { dressed } from '../engine/people/measured/who-wears';
import { armsOf, legsOf, trunkOf } from '../engine/people/models/body';
import { backpack, satchel } from '../engine/people/models/carry';
import { type Fine, PAINT } from '../engine/people/models/paint';
import type { Shape } from '../engine/people/models/shape';
import { standsAside, standsOff } from '../engine/people/models/strap';
import type { Cut, Worn } from '../engine/people/models/trunk';

const before = bodyShown();
beforeAll(() => {
	const b = gunzipSync(readFileSync(new URL('../assets/people.bin', import.meta.url).pathname));
	givePeople(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
	showBody('measured');
});
afterAll(() => {
	showBody(before);
	givePeople(null);
});

const GRADES: Fine[] = ['closest', true, false];
const TOPS: [Cut, Worn][] = [
	['shirt', ''],
	['shirt', 'collar'],
	['shirt', 'tucked'],
	['shirt', 'knit'],
	['shirt', 'hood'],
	['jacket', ''],
	['jacket', 'lapel'],
	['jacket', 'hood'],
	['coat', ''],
	['coat', 'hood'],
	['puffer', ''],
	['dress', ''],
	['midi', '']
];
const sexOf = (cut: Cut) =>
	cut === 'dress' || cut === 'midi' ? (['woman'] as const) : (['man', 'woman'] as const);

/** Edges that only one triangle has, by the height of their middle: rims of cloth, or holes in it. */
function rims(s: Shape): number[][] {
	const id = (p: readonly number[]) => p.map((v) => Math.round(v * 5000)).join();
	const seen = new Map<string, { n: number; mid: number[] }>();
	for (let i = 0; i < s.corners.length; i += 3)
		for (let k = 0; k < 3; k++) {
			const [a, b] = [s.corners[i + k]!.p, s.corners[i + ((k + 1) % 3)]!.p];
			const [ka, kb] = [id(a), id(b)];
			if (ka === kb) continue;
			const key = ka < kb ? ka + kb : kb + ka;
			const e = seen.get(key) ?? { n: 0, mid: a.map((v, j) => (v + b[j]!) / 2) };
			e.n++;
			seen.set(key, e);
		}
	return [...seen.values()].filter((e) => e.n === 1).map((e) => e.mid);
}

test('nobody looks into a top at the armhole', () => {
	for (const [cut, worn] of TOPS)
		for (const sex of sexOf(cut))
			for (const fine of GRADES) {
				const open = rims(trunkOf(cut, fine, sex, worn)).filter(
					([x, y]) => Math.abs(x!) > 0.153 && y! > 1.3 && y! < 1.45
				);
				expect({ cut, worn, sex, fine, open: open.length }).toEqual({
					...{ cut, worn, sex, fine },
					open: 0
				});
			}
});

test('a strap lies on the cloth all the way, on every kind of clothes', () => {
	for (const under of ['light', 'over', 'padded'] as const)
		for (const sex of ['man', 'woman'] as const) {
			const who = { sex, under };
			for (const make of [backpack, satchel]) {
				const ways = make('closest', who).corners.filter(
					({ p, paint }) =>
						paint === (make === backpack ? PAINT.black : PAINT.bag) && p[1] > 1.12 && p[1] < 1.36
				);
				const front = ways.filter(({ p }) => p[2] < 0 && Math.abs(p[0]) < 0.13);
				expect(front.length).toBeGreaterThan(20);
				for (const { p } of front) {
					const off = -p[2] - standsOff(who, p[0], p[1], 2, -1);
					expect(off).toBeGreaterThan(-0.004);
					expect(off).toBeLessThan(0.045);
				}
			}
			expect(standsAside(who, 1.05, 0, 0.01)).toBeGreaterThan(0.12);
		}
});

test('cloth folds in thirteen maps, most where a joint bends', () => {
	const at = measuredFolds();
	expect(FOLDS.length).toBe(13);
	const steep = (map: number, from: number, to: number) => {
		let sum = 0;
		for (let up = from; up < to; up += 0.01)
			for (let across = 0; across < 1; across += 0.05)
				sum += Math.abs(at(map, across, up + 0.01) - at(map, across, up));
		return sum / (to - from);
	};
	for (const [map, name] of FOLDS.entries()) {
		const heights = Array.from({ length: 900 }, (_, i) => at(map, (i % 30) / 30, i / 900));
		const far = Math.max(...heights) - Math.min(...heights);
		expect({ name, far: far > 0.003 && far < 0.04 }).toEqual({ name, far: true });
	}
	const elbow = FOLDS.indexOf('sleeveBentA');
	expect(steep(elbow, 0.4, 0.56)).toBeGreaterThan(1.3 * steep(FOLDS.indexOf('sleeveA'), 0.4, 0.56));
});

const brightness = (hex: number) => {
	const [r, g, b] = [hex >> 16, (hex >> 8) & 255, hex & 255];
	return (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
};
test('the street wears pullovers, blazers and parkas, mostly in quiet colours', () => {
	const who = { woman: false, child: false, old: false };
	const all = Array.from({ length: 500 }, (_, i) => [chance(i, 3), chance(i, 4)] as const);
	const of = (cut: Cut) =>
		all.map(([a, b]) => dressed({ cut, arms: 'long', legs: 'trousers' }, who, a, b));
	const share = (list: { worn: Worn; over: Worn }[], what: Worn) =>
		list.filter((l) => l.worn === what || l.over === what).length / list.length;
	expect(share(of('shirt'), 'knit') + share(of('shirt'), 'hood')).toBeGreaterThan(0.4);
	expect(share(of('jacket'), 'lapel')).toBeGreaterThan(0.15);
	expect(share(of('coat'), 'hood')).toBeGreaterThan(0.3);
	for (const cut of ['shirt', 'jacket', 'coat'] as const) {
		const dyes = of(cut).flatMap((l) => (l.dyes ? [l.dyes] : []))[0]!;
		const sum = dyes.reduce((s, [, n]) => s + n, 0);
		const loud = dyes.reduce((s, [hex, n]) => s + (brightness(hex) > 0.3 ? n : 0), 0);
		expect(loud / sum).toBeLessThan(0.12);
	}
	expect(dressed({ cut: 'shirt', arms: 'long', legs: 'trousers' }, who, 0.2, 0.5)).toEqual(
		dressed({ cut: 'shirt', arms: 'long', legs: 'trousers' }, who, 0.2, 0.5)
	);
});

test('leggings are worn under long coats by some, and under short tops by nobody', () => {
	const worn = (cut: Cut, woman: boolean) =>
		Array.from({ length: 300 }, (_, i) =>
			dressed(
				{ cut, arms: 'long', legs: 'trousers' },
				{ woman, child: false, old: false },
				...([chance(i, 5), chance(i, 6)] as const)
			)
		).filter((l) => l.legs === 'tights').length / 300;
	expect(worn('coat', true)).toBeGreaterThan(0.1);
	expect(worn('coat', true)).toBeLessThan(0.3);
	expect(worn('coat', false) + worn('jacket', true) + worn('shirt', true)).toBe(0);
});

test('no piece of clothing costs more than its distance allows', () => {
	const count = (s: Shape) => s.corners.length / 3;
	for (const [n, fine] of GRADES.entries()) {
		for (const [cut, worn] of TOPS)
			for (const sex of sexOf(cut))
				expect(count(trunkOf(cut, fine, sex, worn))).toBeLessThan([1950, 720, 260][n]!);
		for (const cut of ['long', 'thick', 'short', 'none'] as const)
			for (const sex of ['man', 'woman'] as const)
				expect(count(armsOf(cut, fine, sex))).toBeLessThan([2000, 560, 200][n]!);
		for (const cut of ['trousers', 'shorts', 'tights', 'skirt', 'bare'] as const)
			expect(count(legsOf(cut, fine, 'woman'))).toBeLessThan([2650, 800, 200][n]!);
	}
});
