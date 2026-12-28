// The height of the city is asked everywhere and all the time, near the eye and at its other end. One
// small list stands in for the whole map that shaped the walk along the Isar, to the millimetre.
import { expect, test } from 'bun:test';
import { WORLD } from '../city/geo';
import { type HeightAt, heightField, type HeightMeta } from '../city/height';
import { unpack, pack } from '../city/pack';
import { read, wholeCity } from '../bake/tiles/ground/city';
import { liftFile } from '../bake/tiles/ground/lift';
import { atWalk } from '../engine/isar/north/plan';
import { greenWith, landWith, lifted, walkOf } from '../engine/isar/north/opened';
import type { GreenAt } from '../engine/meadow/contract';
import { forget, landOf } from '../engine/opening';
import type { Kit } from '../engine/parts';
import type { PartName } from '../engine/solid/register';
import { type LiftMeta, liftOf } from '../engine/stream/land/lift';
import { whole } from './stream-ground/map';

/** What the bake wrote down of the walk's land, as a page reads it. */
function lift(): HeightAt {
	const { arrays, meta } = liftFile(whole().walk);
	return liftOf(unpack<LiftMeta>(pack(arrays, meta).buffer as ArrayBuffer));
}
/** The city's height as a page has it that never read the whole map. */
function small(): HeightAt {
	const { meta, arrays } = read<HeightMeta>('terrain');
	const height = landOf(heightField(meta, arrays.cm as Int16Array), true);
	lifted(height, lift());
	return height;
}

test('without the map of the ground everybody stands as high as with it', () => {
	const [own, all] = [small(), whole().height];
	expect(walkOf(own)).toBeUndefined();
	let [walks, bent, most] = [0, 0, 0];
	for (let z = WORLD.minZ; z < WORLD.maxZ; z += 3.7)
		for (let x = WORLD.minX; x < WORLD.maxX; x += 3.1) {
			const off = Math.abs(own(x, z) - all(x, z));
			if (off > most) most = off;
			if (atWalk(x, z)) walks++;
			if (off > 0) bent++;
		}
	expect(most).toBeLessThan(0.00051);
	expect([walks > 40_000, bent > 10_000]).toEqual([true, true]);
}, 120_000);

test('over every edge of the walk it stays the same number', () => {
	const [own, all] = [small(), whole().height];
	let [seen, most] = [0, 0];
	for (let z = -1290; z < 640; z += 0.7)
		for (let x = 700; x < 1700; x += 0.9) {
			if (atWalk(x, z, 3) || !atWalk(x, z, -8)) continue;
			seen++;
			most = Math.max(most, Math.abs(own(x, z) - all(x, z)));
		}
	expect(seen).toBeGreaterThan(20_000);
	expect(most).toBeLessThan(0.00051);
}, 120_000);

/** Bytes of all lists there are. */
const held = () => {
	Bun.gc(true);
	return process.memoryUsage().external;
};
/** A page that read the map to plant its trees, stands now, and has let go of what nobody asks. */
function stood(comes?: ReadonlySet<PartName>) {
	const { baked, height } = wholeCity();
	lifted(height, lift());
	const [city, flat]: [GreenAt, HeightAt] = [(_x, _z, out) => ({ ...out, edge: 7 }), () => 7];
	const [green, lies] = [greenWith(height, city), landWith(height, flat)];
	const edge = () => green(1450, -200, {} as never).edge;
	const before = [!!walkOf(height), edge(), lies(1450, -200)];
	const left = new Set<PartName>(['viaduct at Candidplatz', 'gateways and yards']);
	const forgets = (more: PartName[]) =>
		forget({ baked, height, left: new Set([...left, ...more]), comes } as unknown as Kit, true);
	return { height, edge, lies, before, forgets };
}

test('where the walk is not built its land goes, and only the small answer stays', async () => {
	const walk: PartName = 'Isar walk, north';
	const { height, edge, lies, before, forgets } = stood();
	expect([before[0], before[1] === 7, before[2] === 7]).toEqual([true, false, false]);
	forgets([]);
	expect(walkOf(height)).toBeDefined();
	const [full, high] = [held(), height(1450, -200)];
	forgets([walk]);
	expect(walkOf(height)).toBeUndefined();
	expect(Math.abs(height(1450, -200) - high)).toBeLessThan(0.00051);
	// Grass grows there as anywhere in the city, for it is the map's lawn that is drawn.
	expect([edge(), lies(1450, -200)]).toEqual([7, 7]);
	await new Promise((done) => setTimeout(done, 20));
	const freed = (full - held()) / 1e6;
	console.log('the land of the walk was', freed.toFixed(1), 'MB');
	expect(freed).toBeGreaterThan(12);
	const waits = stood(new Set([walk]));
	waits.forgets([walk]);
	expect(walkOf(waits.height)).toBeDefined();
}, 120_000);
