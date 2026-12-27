// The grid the map is cut into: every place has one tile, its name says where it lies.
import { expect, test } from 'bun:test';
import { WORLD } from '../city/geo';
import { awayFrom, boxOf, DIGITS, tileAt, tilesIn } from '../city/tile';

test('Marienplatz lies in the tile PLANET.md names', () => {
	expect(tileAt(0, 0, 17)).toBe('10023202221112112');
	expect(tileAt(0, 0)).toBe('1002320222111211');
});

test('tiles cover the map without a gap and without lying over each other', () => {
	const all = tilesIn();
	expect(new Set(all).size).toBe(all.length);
	for (let n = 0; n < 4000; n++) {
		const x = WORLD.minX + ((n * 0.6180339887) % 1) * (WORLD.maxX - WORLD.minX);
		const z = WORLD.minZ + ((n * 0.7548776662) % 1) * (WORLD.maxZ - WORLD.minZ);
		const holds = all.filter((id) => awayFrom(boxOf(id), x, z) === 0);
		expect(holds).toEqual([tileAt(x, z)]);
	}
	const { minX, maxX, minZ, maxZ } = boxOf(tileAt(0, 0));
	expect(Math.round(maxX - minX)).toBe(409);
	expect(Math.round(maxZ - minZ)).toBe(611);
	expect(tileAt(0, 0)).toHaveLength(DIGITS);
});
