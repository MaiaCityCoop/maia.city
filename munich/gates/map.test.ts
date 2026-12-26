// The map is Munich, not something like it: real distances, real places where they belong, every
// square metre of ground covered once.
import { expect, test } from 'bun:test';
import { toLocal, WORLD } from '../city/geo';
import { asset } from './read';

const R = 6371008.8;
function overEarth(a: [number, number], b: [number, number]): number {
	const rad = Math.PI / 180;
	const s =
		Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 +
		Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
	return 2 * R * Math.asin(Math.sqrt(s));
}

test('distances are true to a third of a percent', () => {
	const marienplatz: [number, number] = [11.5755, 48.1373];
	for (const to of [
		[11.5655, 48.1392],
		[11.5822, 48.1351],
		[11.5677, 48.134],
		[11.5776, 48.1425]
	] as [number, number][]) {
		const [ax, az] = toLocal(...marienplatz);
		const [bx, bz] = toLocal(...to);
		const real = overEarth(marienplatz, to);
		expect(Math.abs(Math.hypot(bx - ax, bz - az) / real - 1)).toBeLessThan(0.0034);
	}
});

// Written down independently of the map data and rounded to about an arc second (30 m), so this
// catches a shifted or mirrored city, not a metre.
const PLACES: [string, number, number][] = [
	['Frauenkirche', 11.573611, 48.138611],
	['Theatinerkirche', 11.576667, 48.141944],
	['St. Peter', 11.575833, 48.136389],
	['Neues Rathaus', 11.575833, 48.1375],
	['Altes Rathaus', 11.576667, 48.136667],
	['Isartor', 11.581944, 48.135],
	['Feldherrnhalle', 11.577222, 48.141667]
];

test('the landmarks stand where they stand', () => {
	const { meta } = asset<{ places: { name: string; x: number; z: number }[] }>('buildings');
	const far = PLACES.map(([name, lon, lat]) => {
		const [x, z] = toLocal(lon, lat);
		const off = meta.places
			.filter((p) => p.name.includes(name))
			.map((p) => Math.hypot(p.x - x, p.z - z));
		return [name, Math.round(Math.min(...off, 9999))] as const;
	}).filter(([, off]) => off > 45);
	expect(far).toEqual([]);
});

test('every square metre of ground belongs to exactly one surface', () => {
	const { meta } = asset<{ squareMetres: Record<string, number> }>('ground');
	const sum = Object.values(meta.squareMetres).reduce((a, b) => a + b, 0);
	const all = (WORLD.maxX - WORLD.minX) * (WORLD.maxZ - WORLD.minZ);
	expect(Math.abs(sum / all - 1)).toBeLessThan(0.0005);
});
