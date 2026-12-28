// The houses from afar as walls and roofs, for as long as the map is not there: what the eye keeps
// clear of when it hovers, and what still stops somebody where a tile was lost.
import { expect, test } from 'bun:test';
import { Walls } from '../city/outlines';
import { newTouch } from '../engine/move/solids';
import { CoarseWalls, coarseOf, coarseStanding } from '../engine/stream/early/coarse';
import type { FarMeta } from '../engine/stream/houses/mason';
import { WAYS } from '../engine/landmarks/passages';
import { type HouseMeta, readTile } from '../engine/stream/houses/data';
import { NearWalls, standingIn } from '../engine/stream/houses/solid';
import { asset, ground, outlines } from './read';

const { arrays, meta } = asset<FarMeta>('tiles/far');
const { list } = outlines();
const walls = new CoarseWalls(coarseOf(arrays));

/** Places all over the city, half of them in a house. */
function* places(many: number, among = list): Generator<readonly [number, number]> {
	let seed = 7;
	const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	for (let k = 0; k < many; k++) {
		const [x, z] = among[Math.floor(next() * among.length)]!.ring[0]!;
		yield [x + (next() - 0.5) * 30, z + (next() - 0.5) * 30];
	}
}

test('the eye finds the roofs and the walls before the map is there', () => {
	const real = new Walls(list);
	let [same, near, count] = [0, 0, 0];
	for (const [x, z] of places(6000)) {
		const [here, there] = [walls.roof(x, z), real.roof(x, z)];
		count++;
		if ((here === null) === (there === null)) same++;
		if (here !== null && there !== null && Math.abs(here - there) < 1.5) near++;
		else if (here === null && there === null) near++;
		if (here !== null) expect(walls.blocks(x, z)).toBe(true);
	}
	expect(same / count).toBeGreaterThan(0.93);
	expect(near / count).toBeGreaterThan(0.9);
	expect(walls.bytes).toBeLessThan(2e6);
});

test('where a tile was lost its houses still stop whoever walks', async () => {
	let [stopped, inside] = [0, 0];
	const at = (tile: string) => meta.tiles.findIndex(({ id }) => id === tile);
	for (const [i, { box }] of meta.tiles.entries()) {
		if (i % 20 !== 3) continue;
		const near = new NearWalls(meta.tiles, async (id) => coarseStanding(arrays, at(id)));
		const here = list.filter(({ ring: [spot] }) => {
			const [x, z] = spot!;
			return x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ;
		});
		const [x, z] = [(box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2];
		for (let k = 0; k < 3000 && (near.waiting || !near.size); k++) {
			near.update(x, z);
			await new Promise((done) => setTimeout(done));
		}
		expect(near.here(x, z)).toBe(true);
		for (const [u, v] of places(60, here)) {
			const roof = walls.roof(u, v);
			if (roof === null || !near.here(u, v)) continue;
			inside++;
			if (near.stands(u, v, 0.4, roof - 2, roof - 0.5, newTouch())) stopped++;
		}
	}
	expect(inside).toBeGreaterThan(100);
	expect(stopped / inside).toBeGreaterThan(0.98);
});

test('a landmark lets nobody through its gate before it stands: the house drawn there has none', async () => {
	const near = new NearWalls(meta.tiles, async (id) =>
		standingIn(readTile(asset<HouseMeta>(`tiles/${id}`)))
	);
	const [height, touch] = [ground(), newTouch()];
	const shut: string[] = [];
	const open: string[] = [];
	for (const [name, [way]] of Object.entries(WAYS)) {
		const { from, to } = way!;
		do {
			near.update(...from);
			await new Promise((done) => setTimeout(done));
		} while (near.waiting);
		const stops = (): boolean[][] =>
			Array.from({ length: 60 }, (_, k) => {
				const [x, z] = [0, 1].map((i) => from[i]! + ((to[i]! - from[i]!) * k) / 59);
				const y = height(x!, z!);
				// On foot, and as a drone.
				const walks = near.stands(x!, z!, 0.35, y + 0.4, y + 1.8, touch);
				return [walks, near.holds(x!, y + 1.2, z!, 0.3, touch)];
			});
		// The temple in the Hofgarten is open up to its own dome, which is no house.
		const dome = () => near.roof((from[0] + to[0]) / 2, (from[1] + to[1]) / 2);
		near.given(new Set());
		const before = stops();
		if (name === 'Dianatempel') expect(dome()).toBeGreaterThan(5);
		near.given(new Set([name]));
		const after = stops();
		if (name === 'Dianatempel') expect(dome()).toBe(null);
		if ([0, 1].every((how) => before.some((at) => at[how]))) shut.push(name);
		if (!after.flat().some(Boolean)) open.push(name);
	}
	const all = Object.keys(WAYS).toSorted();
	expect(shut.toSorted()).toEqual(all);
	expect(open.toSorted()).toEqual(all);
});
