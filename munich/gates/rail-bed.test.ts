// The trains at Ostbahnhof stand on rails, and those lie on sleepers a finger's breadth over the ground.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Mesh } from 'three';
import { spot, along, type Track } from '../engine/hacker/field/tracks';
import { Bed, STATION, tracksAt } from '../engine/rail/bed';
import { eastern } from '../engine/rail/east';
import { made } from '../engine/render/queue';
import { openPage, type Page } from './stream-town';

let page: Page;
beforeAll(async () => void (page = await openPage()), 60_000);
afterAll(() => page.close());

const inside = (x: number, z: number, rim = 30) =>
	x > STATION.west + rim &&
	x < STATION.east - rim &&
	z > STATION.north + rim &&
	z < STATION.south - rim;

/** How far a place is from the nearest of the tracks, sideways and in height. */
function off(tracks: readonly Track[], x: number, y: number, z: number): [number, number] {
	let best: [number, number] = [Infinity, 0];
	for (const { line, high } of tracks)
		for (let i = 1; i < line.length; i++) {
			const [[ax, az], [bx, bz]] = [line[i - 1]!, line[i]!];
			const long = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
			const t = Math.min(Math.max(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / long, 0), 1);
			const far = Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z);
			if (far < best[0]) best = [far, Math.abs(high[i - 1]! + (high[i]! - high[i - 1]!) * t - y)];
		}
	return best;
}

test('under every train there are rails, as high as its wheels', () => {
	const { baked, height } = page.kit;
	const ways = eastern(baked.streets, height);
	const laid = made(tracksAt(baked.streets, height, ways));
	const at = spot();
	const wrong: string[] = [];
	let seen = 0;
	for (const track of ways)
		for (let s = 0; s < track.long; s += 12) {
			along(track, s, at);
			if (!inside(at.x, at.z)) continue;
			seen++;
			const [side, up] = off(laid, at.x, at.y, at.z);
			if (side > 0.12 || up > 0.03)
				wrong.push(`${at.x.toFixed(0)},${at.z.toFixed(0)}: ${side.toFixed(2)} ${up.toFixed(2)}`);
		}
	expect(seen).toBeGreaterThan(100);
	expect(wrong).toEqual([]);
});

test('sleepers show over the ground, and all of it is light', () => {
	const { baked, height } = page.kit;
	const bed = new Bed();
	made(bed.grow(page.kit, eastern(baked.streets, height)));
	const [rails, sleepers] = bed.object.children as Mesh[];
	const { array, count } = sleepers!.geometry.attributes.position!;
	let most = -1;
	for (let i = 0; i < count; i++) {
		const [x, y, z] = [array[i * 3]!, array[i * 3 + 1]!, array[i * 3 + 2]!];
		most = Math.max(most, y - height(x, z));
	}
	expect(most).toBeGreaterThan(0.03);
	expect(most).toBeLessThan(0.12);
	const bytes = [rails!, sleepers!].reduce(
		(sum, { geometry: g }) =>
			sum +
			g.index!.array.byteLength +
			Object.values(g.attributes).reduce((a, b) => a + b.array.byteLength, 0),
		0
	);
	console.log(`rails and sleepers at Ostbahnhof: ${(bytes / 1e6).toFixed(2)} MB`);
	expect(bytes).toBeLessThan(3e6);
	bed.dispose();
});
