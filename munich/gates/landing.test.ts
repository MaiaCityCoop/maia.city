// Every place of the menu is a spot to come down on: one lands on dry ground, inside nothing, and can
// walk away from it. The first list named middles of things, so its visitors came down in the
// Chinese Tower, in the current of the Eisbach and in a lorry behind the beer tents.
import { expect, test } from 'bun:test';
import { surfaceAt } from '../engine/eisbach/plan';
import { frame, isBridge, onStreet } from '../engine/hacker/plan';
import { lakeAt } from '../engine/lake/place';
import { toCity } from '../engine/wiesn/site';
import { closed, shedsOn } from '../engine/wiesn/stalls/closed';
import { PLACES } from '../ui/places';
import { height, space } from './solid/town';

/** Metres one can walk before something is in the way, at most, and how many of the sixteen ways
 * from a spot have to be as long: a corner of a full market still has three. */
const [FAR, WAYS] = [12, 3];

/** The fair brings what stands behind its tents when it is built. */
const sheds = shedsOn(height);
let there = false;
space().rooms.push({ floor: () => null, free: () => null, solids: () => (there ? sheds : null) });

function walks(x: number, z: number, way: number): number {
	const [dx, dz] = [Math.sin(way), Math.cos(way)];
	const from = height(x, z);
	for (let far = 0; far < FAR; far += 0.5) {
		const [px, pz] = [x + dx * far, z + dz * far];
		const y = space().floor(px, from + 1.2, pz);
		if (Math.abs(y - from) > 2.5 || !space().free(px, y, pz, 0.3, 1.8)) return far;
	}
	return FAR;
}

test('whoever comes down on a place of the menu stands on dry ground and can walk away', () => {
	const shut = PLACES.flatMap(({ label, at: [x, z], fair = false }) => {
		space().season(fair ? 'autumn' : 'summer');
		there = fair;
		const wet = !!lakeAt(x, z, 0) || !!surfaceAt(x, z, 0);
		const ways = Array.from({ length: 16 }, (_, k) => walks(x, z, (k * Math.PI) / 8));
		const open = ways.filter((far) => far === FAR).length;
		return wet || open < WAYS ? [`${label}: ${wet ? 'in the water' : `${open} ways`}`] : [];
	});
	expect(shut).toEqual([]);
}, 100_000);

test('whoever goes to the Hackerbrücke comes down on it, on the pavement, and not on the rails below', () => {
	const [x, z] = PLACES.find(({ part }) => part === 'Hackerbrücke')!.at;
	expect(onStreet(x, z)).not.toBeNull();
	expect(isBridge(frame(x, z)[0])).toBe(true);
	expect(height(x, z)).toBeGreaterThan(3);
	expect(height(x, z)).toBeGreaterThan(height(x + 12, z) + 5);
});

test('nobody stands in a lorry or a container behind the tents, or walks through one', () => {
	there = true;
	const all = closed();
	expect(all.length).toBeGreaterThan(2000);
	const inside = all.filter(({ a, b }) => {
		const [x, z] = toCity(a, b);
		return space().free(x, height(x, z), z, 0.3, 1.8);
	});
	expect(inside.map(({ a, b }) => `${a}, ${b}`)).toEqual([]);
	// Whoever comes down on the roof of one is put beside it.
	const [x, z] = toCity(64.4, -135.6);
	const at = { x, y: height(x, z), z };
	expect(space().push(at, 0.3, 1.8)).toBe(true);
	expect(Math.hypot(at.x - x, at.z - z)).toBeGreaterThan(1);
}, 100_000);
