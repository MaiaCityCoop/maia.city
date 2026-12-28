// Roofs from afar: a block round a yard slopes down to the street and to the yard, and what one
// sees from a kilometre up stays close to the real roof.
import { expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import { areaOf, type FarHouse, farFile } from '../bake/tiles/far';
import { readTown } from '../bake/tiles/town';
import type { Pt } from '../city/geo';
import { TILES } from '../bake/tiles/index';
import { farTown } from '../engine/stream/houses/far';
import { DEEP, lidOver, planOf } from '../engine/stream/houses/lid';
import { once } from './standing/town';

const box = (a: number, b: number): Pt[] => [
	[a, a],
	[b, a],
	[b, b],
	[a, b]
];
const block = [box(0, 40), box(12, 28)];
const ids = readdirSync(TILES).flatMap((name) => name.match(/^\d+(-\d+)?(?=\.bin$)/)?.[0] ?? []);
const far = once(() => farFile(readTown(), ids));
const pitched = ({ h }: FarHouse) => h.cover !== 'deck' && h.top - h.eaves >= 2;
const plain = ({ lid }: FarHouse) => lid.shape === 'flat' || lid.shape === 'level';
const plan = (all: readonly FarHouse[]) => all.reduce((sum, f) => sum + areaOf(f.rings[0]!), 0);

test('a block round a yard slopes from every wall to a ridge', () => {
	const slabs = lidOver(block, 'wings', { turn: 5 / DEEP, hidden: () => false });
	// It covers the house once: nothing over the yard, nothing left open.
	expect(slabs.reduce((sum, s) => sum + planOf(s), 0)).toBeCloseTo(1600 - 256, 3);
	const at = new Map(slabs.flatMap(({ spots }) => spots.map(([x, z, up]) => [`${x},${z}`, up])));
	for (const [x, z] of block.flat()) expect(at.get(`${x},${z}`)).toBe(0);
	for (const [x, z] of [...box(5, 35), ...box(7, 33)]) expect(at.get(`${x},${z}`)).toBe(1);
	expect(slabs.some(({ wall }) => wall)).toBe(false);
});

test('a short wall beside a neighbour leans where its slopes do', () => {
	// The last wall is hidden, but the one before it reaches farther than it is long.
	const house: Pt[] = [
		[-135, -80],
		[-130, -97],
		[-114, -93],
		[-120, -77],
		[-126, -77]
	];
	const hidden = (i: number) => i === 2 || i === 4;
	const slabs = lidOver([house], 'wings', { turn: 60, hidden });
	expect(slabs.filter(({ wall }) => wall)).toHaveLength(1);
	for (const slab of slabs) if (slab.wall) expect(planOf(slab)).toBeLessThan(0.5);
});

test('beside a neighbour it stands upright up to the ridge', () => {
	const slabs = lidOver([box(0, 20)], 'wings', { turn: 5 / DEEP, hidden: (i) => i === 1 });
	const gable = slabs.filter(({ wall }) => wall);
	expect(gable).toHaveLength(1);
	expect(gable[0]!.spots.every(([x]) => x === 20)).toBe(true);
	expect(slabs.reduce((sum, s) => sum + planOf(s), 0)).toBeCloseTo(400, 3);
});

test('hardly a pitched roof of the city looks flat from afar', () => {
	const all = far().all.filter(pitched);
	const yards = all.filter(({ rings }) => rings.length > 1);
	expect(yards.length).toBeGreaterThan(60);
	expect(plan(yards.filter(plain)) / plan(yards)).toBeLessThan(0.1);
	expect(plan(all.filter(plain)) / plan(all)).toBeLessThan(0.1);
	const off = all.reduce((sum, f) => sum + f.lid.off * areaOf(f.rings[0]!), 0) / plan(all);
	expect(off).toBeLessThan(1.1);
}, 100_000);

test('and no roof hangs over its walls or crosses itself', () => {
	for (const { rings, lid, hidden } of far().all) {
		if (lid.shape !== 'wings') continue;
		const shut = hidden.flat();
		const slabs = lidOver(rings, 'wings', { turn: lid.turn, hidden: (i) => shut[i]! });
		const house = areaOf(rings[0]!) - rings.slice(1).reduce((sum, r) => sum + areaOf(r), 0);
		const covered = slabs.reduce((sum, s) => sum + planOf(s), 0);
		expect(Math.abs(covered - house)).toBeLessThan(house * 0.02 + 1);
	}
}, 100_000);

test('it stays light', () => {
	const { sheets } = farTown(far().arrays);
	const bytes = sheets.reduce(
		(sum, s) => sum + (s ? s.rows[0]!.array.byteLength + s.index!.byteLength : 0),
		0
	);
	console.log(`  the whole city from afar: ${(bytes / 1e6).toFixed(2)} MB on the card`);
	expect(bytes).toBeLessThan(9e6);
	for (const s of sheets) if (s) expect(s.rows[0]!.array.length / 4).toBeLessThan(65_536);
}, 100_000);
