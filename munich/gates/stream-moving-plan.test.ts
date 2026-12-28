// The plan of the city's streets that a phone keeps is small and flat, and it answers as before: the
// half metre squares of the ground, and what stands on them.
import { expect, test } from 'bun:test';
import { CORE } from '../city/geo';
import { Bodies } from '../engine/people/plan/bodies';
import { chance } from '../engine/people/random';
import { type Person, someone } from '../engine/people/crowd';
import type { Ways } from '../engine/people/loops';
import { Squares } from '../engine/people/squares';
import { People, type Place } from '../engine/people/table';
import { made } from '../engine/render/queue';
import { Lying } from '../engine/traffic/network/lying';

/** Numbers between 0 and 1 that are the same in every run. */
const rolls = (salt: number) => {
	let n = 0;
	return () => chance(n++, salt);
};

test('two plans of the ground lie in one, small, and every square answers the same', () => {
	const [wide, high] = [130, 77];
	const cells = new Uint8Array(wide * high).fill(3);
	const lifts = new Int8Array(wide * high);
	const next = rolls(7);
	const spot = (n: number) => Math.floor(next() * n);
	// A street, a house, lamps, and one corner where every square is another.
	for (let i = 0; i < wide * 20; i++) [cells[i], lifts[i]] = [1, -10];
	for (let k = 0; k < 60; k++) cells[spot(wide * high)] = 128 + spot(20);
	for (let j = 40; j < 60; j++)
		for (let i = 90; i < 130; i++) {
			cells[j * wide + i] = spot(256);
			lifts[j * wide + i] = spot(256) - 128;
		}
	const squares = made(Squares.of(cells, lifts, wide));
	for (let i = 0; i < cells.length; i++)
		expect([i, squares.cell(i), squares.lift(i)]).toEqual([i, cells[i]!, lifts[i]!]);
	// Without the noisy corner a tenth of it would do.
	const plain = made(Squares.of(cells.fill(3, 40 * wide), lifts.fill(0, 40 * wide), wide));
	expect(plain.bytes).toBeLessThan((cells.length + lifts.length) / 5);
});

test('what stands on the ground is found the same when its plan rests, from a tenth of the memory', () => {
	const next = rolls(3);
	const [all, rested] = [new Bodies(), new Bodies()];
	const x = () => CORE.minX + next() * 300;
	const z = () => CORE.minZ + next() * 300;
	for (let k = 0; k < 900; k++) {
		const [a, b, turn] = [x(), z(), next() * 7];
		for (const one of [all, rested])
			if (k % 3) one.post(a, b, 0.1 + (k % 9) / 9);
			else one.box(a, b, 0.4 + (k % 5), 0.3, turn);
	}
	const before = rested.bytes;
	rested.rest();
	expect(rested.bytes).toBeLessThan(before / 10);
	let met = 0;
	for (let k = 0; k < 40_000; k++) {
		const [a, b] = [x() - 5, z() - 5];
		const gap = all.gap(a, b);
		if (gap < 0) met++;
		// To the tenth of a millimetre.
		expect(rested.gap(a, b)).toBeCloseTo(gap, 4);
	}
	expect(met).toBeGreaterThan(300);
	expect(() => rested.post(0, 0, 1)).toThrow();
});

test('the places of the lanes are found the same as by looking at each, from half the memory', () => {
	const next = rolls(11);
	const [paths, places] = [90, 400];
	// Lanes that wander, a place every metre and a half.
	const at = new Float32Array(paths * places * 2);
	for (let p = 0; p < paths; p++) {
		let [x, z, way] = [(next() - 0.5) * 900, (next() - 0.5) * 900, next() * 7];
		for (let k = 0; k < places; k++) {
			at.set([x, z], (p * places + k) * 2);
			way += (next() - 0.5) * 0.2;
			[x, z] = [x + Math.cos(way) * 1.5, z + Math.sin(way) * 1.5];
		}
	}
	const lying = new Lying(
		(path, k, out) => {
			[out.x, out.z] = [at[(path * places + k) * 2]!, at[(path * places + k) * 2 + 1]!];
			return k;
		},
		Array.from({ length: paths }, (_, path) => [path, places] as const)
	);
	expect(lying.bytes).toBeLessThan(paths * places * 9);
	let met = 0;
	for (let n = 0; n < 300; n++) {
		const [x, z] = [(next() - 0.5) * 900, (next() - 0.5) * 900];
		const near: string[] = [];
		for (let i = 0; i < paths * places; i++)
			if ((at[i * 2]! - x) ** 2 + (at[i * 2 + 1]! - z) ** 2 < 36)
				near.push(`${Math.floor(i / places)} ${i % places}`);
		const found = [...lying.around(x, z, 6)].map(({ path, s }) => `${path} ${s}`);
		expect(found.sort()).toEqual(near.sort());
		met += near.length;
	}
	expect(met).toBeGreaterThan(500);
});

test('the ways of the people lie in half the memory, and everybody is where the card draws them', () => {
	const next = rolls(5);
	const ways: Ways = { at: [], loops: [] };
	const people: Person[] = [];
	for (let l = 0; l < 60; l++) {
		const [x, z, r] = [(next() - 0.5) * 1900, (next() - 0.5) * 1900, 6 + next() * 160];
		const count = Math.round((r * 2 * Math.PI) / 0.8);
		const loop = { start: ways.at.length / 4, count, step: 0.8, pace: 1.3, gates: [] };
		for (let k = 0; k < count; k++) {
			const a = (k / count) * Math.PI * 2;
			const [c, s] = [Math.cos(a), Math.sin(a)];
			ways.at.push(x + c * r, 510 + s * 9 + r / 20, z + s * r, Math.atan2(-s, -c));
		}
		ways.loops.push(loop as unknown as Ways['loops'][number]);
		for (let k = 0; k < 5; k++)
			people.push(
				someone(l * 8 + k, { loop: loop as unknown as Person['loop'], start: next() * r })
			);
	}
	people.push(someone(7000, { x: 3, z: 4, heading: 1 }));
	const [whole, light] = [0, 1].map(() => new People(people, ways, () => 500)) as [People, People];
	const before = light.trail;
	made(light.rest());
	expect(light.trail).toBeLessThan(before * 0.55);
	const [a, b] = [0, 1].map(() => ({ x: 0, y: 0, z: 0, heading: 0 })) as [Place, Place];
	for (let i = 0; i < people.length; i++)
		for (let k = 0; k < 40; k++) {
			const time = next() * 5000;
			whole.whereIs(i, time, a);
			light.whereIs(i, time, b);
			const turned = Math.sin((a.heading - b.heading) / 2) * 2;
			const off = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z, turned);
			expect([i, time, off < 0.002]).toEqual([i, time, true]);
		}
	for (const it of [whole, light]) it.dispose();
});
