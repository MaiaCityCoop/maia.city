// The gorge around the Eisbach wave: it stays within its budget, grows the same every time, leaves
// the water free, keeps its trunks where the photographs have them and is dim under its crowns.
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import type { BufferGeometry } from 'three';
import { HUES, worn } from '../engine/eisbach/place/cards';
import { growGorge } from '../engine/eisbach/place/index';
import {
	DECK,
	eastAt,
	inPlace,
	landAt,
	QUEUES,
	TREES,
	WALL,
	westAt,
	ZERO
} from '../engine/eisbach/plan';

const gorge = growGorge();
const { cards, canopy } = gorge;
const faces = (g: BufferGeometry) => g.index!.count / 3;
const points = (g: BufferGeometry): [number, number, number][] => {
	const { array, count } = g.attributes.position!;
	return Array.from({ length: count }, (_, i) => [
		array[i * 3]!,
		array[i * 3 + 1]!,
		array[i * 3 + 2]!
	]);
};

test('stays within its share of 260,000 triangles in every season', () => {
	const still = faces(gorge.wood) + faces(gorge.solid) + faces(gorge.earth);
	for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
		const leaves = cards.list.filter((c) => worn(c, season)).length * 2;
		expect(still + leaves).toBeLessThan(190_000);
		expect(leaves).toBeGreaterThan(15_000);
	}
});

test('grows the same every time', () => {
	const again = growGorge();
	expect(again.cards.list.length).toBe(cards.list.length);
	expect(again.cards.list[4711]).toEqual(cards.list[4711]!);
	for (const part of ['wood', 'solid', 'earth'] as const)
		expect(Bun.hash(again[part].attributes.position!.array as Float32Array)).toBe(
			Bun.hash(gorge[part].attributes.position!.array as Float32Array)
		);
}, 60_000);

test('holds no broken numbers', () => {
	for (const part of ['wood', 'solid', 'earth'] as const)
		expect((gorge[part].attributes.position!.array as Float32Array).every(Number.isFinite)).toBe(
			true
		);
	expect(cards.list.every((c) => [...c.at, ...c.along, ...c.face, c.size].every(Number.isFinite)));
});

test('leaves the stream free: nothing built stands in the middle of it', () => {
	const wet = points(gorge.solid).filter(([x, y, z]) => {
		const wide = eastAt(z) - westAt(z);
		const t = (x - westAt(z)) / wide;
		return z < -671 && z > -730 && inPlace(x, z) && t > 0.06 && t < 0.94 && y < ZERO + 2.2;
	});
	expect(wet.length).toBe(0);
});

test('no trunk and no root lies in the water, and boughs keep off the heads of the surfers', () => {
	const low = points(gorge.wood).filter(
		([x, y, z]) => inPlace(x, z) && z < -674 && z > -692 && y < ZERO + 3
	);
	const far = low.filter(([x, , z]) => x - westAt(z) > 1 && eastAt(z) - x > 1);
	expect(far.length).toBe(0);
});

test('every trunk of the plan stands at its place', () => {
	const wood = points(gorge.wood);
	for (const [x, z, kind, , , bole] of TREES) {
		if (kind === 'bush') continue;
		const foot = landAt(x, z);
		const near = wood.some(
			([a, y, b]) => Math.hypot(a - x, b - z) < bole * 1.8 + 0.1 && Math.abs(y - foot) < 0.6
		);
		expect(near ? '' : `${kind} at ${x}, ${z}`).toBe('');
	}
});

test('the ground carries whoever stands on the kerb', () => {
	const earth = points(gorge.earth);
	for (const { at } of QUEUES.east) {
		const [x, z] = at;
		const near = earth
			.map(([a, y, b]) => [Math.hypot(a - x, b - z), y] as const)
			.reduce((best, p) => (p[0] < best[0] ? p : best));
		expect(Math.abs(near[1] - landAt(x, z))).toBeLessThan(0.15);
	}
	const deck = points(gorge.solid).some(
		([x, y, z]) => Math.abs(y - ZERO - DECK.top) < 0.05 && Math.abs(z + 682) < 6 && x < 907
	);
	expect(deck).toBe(true);
});

test('the high bank stays behind the concrete wall', () => {
	// Seen on the 27th of December 2026: a black wedge of earth before the wall's end.
	const [cx, cz] = [eastAt(WALL.end), WALL.end];
	const before = points(gorge.earth).filter(([x, y, z]) => {
		if (x < 911 || z < -681.5 || z > -667 || y < ZERO + 0.8) return false;
		return z > cz ? x < eastAt(z) + 0.12 : (x - cx) * 0.835 + (z - cz) * 0.551 < 0.1;
	});
	expect(before.length).toBe(0);
});

test('it is dim in the wood and lighter over the water', () => {
	const at = (x: number, z: number) => canopy.light([x, ZERO + 1.6, z]);
	expect(at(926, -690)).toBeLessThan(0.4);
	expect(at(911, -680)).toBeGreaterThan(0.5);
	expect(at(911, -680)).toBeLessThan(0.95);
	expect(at(926, -690)).toBeLessThan(at(919, -684));
});

test('leaves fall: fewer in November than in July, hardly any in January', () => {
	for (const kind of ['beech', 'hornbeam', 'maple', 'ash', 'chestnut', 'shrub'] as const) {
		expect(HUES[kind].late).toBeLessThan(0.7);
		expect(HUES[kind].winter).toBeLessThan(0.06);
	}
	expect(HUES.yew.winter).toBe(1);
});

test('files stay short', () => {
	const folder = `${import.meta.dir}/../engine/eisbach/place`;
	for (const file of readdirSync(folder)) {
		const lines = readFileSync(`${folder}/${file}`, 'utf8').split('\n');
		expect(lines.length > 400 ? file : '').toBe('');
		expect(lines.some((l) => l.includes('Math.random') || l.includes('Date.now'))).toBe(false);
	}
});
