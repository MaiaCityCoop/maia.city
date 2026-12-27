// What the city makes of a module's requests: shapes as big as the door reckoned, bodies whose feet
// stay on the ground, places that lie where the manifest says, and no cost while nobody is near.
import { expect, test } from 'bun:test';
import { PerspectiveCamera } from 'three';
import { airFor } from '../engine/air';
import { DAY, sunAt } from '../engine/sun';
import { newSitting, settle } from '../engine/play/boats/crew/body';
import { CLIPS, type Manifest, MATERIALS, PIECE, PIECES, SOUNDS } from '../modules/door/contract';
import { type Bounds, boundsOf, trianglesOf } from '../modules/door/measure';
import { shapeData } from '../modules/draw/build';
import { longOf, poseAt, reelOf } from '../modules/draw/poses';
import { lay, NUMBERS, readAt } from '../modules/draw/reel';
import { waveOf } from '../modules/draw/waves';
import { game } from '../modules/hostile/bench';
import { Playing } from '../modules/play';
import { bodiesOf, floorsOf, groundOf, toCity, toPlace } from '../modules/play/place';

const LISTS: Record<string, number[]> = {
	lathe: [0.1, 0, 0.12, 0.05, 0.05, 0.3, 0, 0.32],
	tube: [0, 0, 0, 0, 0.5, 0.1, 0.4, 0.8, 0],
	net: [0.05, 0.004],
	board: [8, 8, 0]
};

test('every piece has as many triangles as the door reckons, inside the bounds it reckons', () => {
	for (const kind of PIECES)
		for (const round of [0, 0.02]) {
			const list = LISTS[kind] ?? [];
			const p = [PIECES.indexOf(kind), 0, -1, round, 0.4, 0.3, 0.5, 1, 2, 3, 0.4, 0.2, -0.3];
			const row = Float64Array.from([0, 1, ...p, list.length, ...list]);
			const data = shapeData(row);
			const piece = row.subarray(2, 2 + PIECE);
			const b = [0, 0, 0, 0, 0, 0].fill(Number.NaN) as Bounds;
			boundsOf(piece, list, b);
			let real = 0;
			const spot = (i: number) => [...data.subarray(i * 8, i * 8 + 3)];
			for (let i = 0; i < data.length / 8; i += 3) {
				const [a, c, d] = [spot(i), spot(i + 1), spot(i + 2)] as [number[], number[], number[]];
				const [u, v] = [c.map((n, k) => n - a[k]!), d.map((n, k) => n - a[k]!)] as [
					number[],
					number[]
				];
				const area = Math.hypot(
					u[1]! * v[2]! - u[2]! * v[1]!,
					u[2]! * v[0]! - u[0]! * v[2]!,
					u[0]! * v[1]! - u[1]! * v[0]!
				);
				if (area > 1e-9) real++;
				for (const n of [a, c, d])
					for (let k = 0; k < 3; k++) {
						expect(n[k]!).toBeGreaterThan(b[k]! - 1e-3);
						expect(n[k]!).toBeLessThan(b[k + 3]! + 1e-3);
					}
			}
			expect([kind, real <= trianglesOf(piece, list)]).toEqual([kind, true]);
			expect(real).toBeGreaterThan(trianglesOf(piece, list) * 0.6);
		}
});

test('triangles look outwards', () => {
	for (const kind of ['box', 'cylinder', 'ball', 'ring'] as const)
		for (const round of [0, 0.05]) {
			const p = [PIECES.indexOf(kind), 0, -1, round, 1, kind === 'ring' ? 0.2 : 1, 1];
			const data = shapeData(Float64Array.from([0, 1, ...p, 0, 0, 0, 0, 0, 0, 0]));
			// The volume within a closed skin that looks outwards is a positive one.
			let volume = 0;
			for (let i = 0; i < data.length; i += 24) {
				const [a, b, c] = [data.subarray(i), data.subarray(i + 8), data.subarray(i + 16)];
				volume +=
					a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) -
					a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) +
					a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!);
			}
			expect([kind, round, volume / 6 > 0.01]).toEqual([kind, round, true]);
		}
});

test('whoever stands, waits or strikes keeps both feet on the ground, and nothing jumps', () => {
	const [now, was] = [new Float64Array(NUMBERS), new Float64Array(NUMBERS)];
	const body = newSitting();
	const bones = new Float32Array(15 * 12);
	for (const clip of CLIPS) {
		const long = Math.min(longOf(clip), 3);
		for (let t = 0; t <= long; t += 1 / 60) {
			poseAt(clip, t, now);
			expect([...now].every(Number.isFinite)).toBe(true);
			const ankles = [now[19]!, now[22]!];
			// Never both feet in the air but in a run and a jump, and never one under the ground.
			if (clip !== 'jump' && clip !== 'run') expect(Math.min(...ankles)).toBeLessThan(0.2);
			expect(Math.min(...ankles)).toBeGreaterThan(0.05);
			// Strides are not seconds: there the hands may be faster.
			const most = clip === 'walk' || clip === 'run' ? 0.4 : 0.3;
			if (t) for (let k = 6; k < 12; k++) expect(Math.abs(now[k]! - was[k]!)).toBeLessThan(most);
			was.set(now);
			lay(now, 1, body);
			settle(body, bones, 0);
			expect(bones.every(Number.isFinite)).toBe(true);
		}
	}
});

test('the page reads from the table what the movement says, and goes round without a jump', () => {
	const reel = reelOf();
	const [a, b] = [new Float64Array(NUMBERS), new Float64Array(NUMBERS)];
	for (const [i, clip] of CLIPS.entries()) {
		const { long, round } = reel.clips[i]!;
		for (let t = 0; t < long; t += 0.0171) {
			readAt(reel, i, t, a);
			poseAt(clip, t, b);
			const off = Math.max(...a.map((v, k) => Math.abs(v - b[k]!)));
			expect([clip, t, off < 0.03]).toEqual([clip, t, true]);
		}
		if (!round) continue;
		readAt(reel, i, long - 1e-6, a);
		readAt(reel, i, 0, b);
		const off = Math.max(...a.map((v, k) => Math.abs(v - b[k]!)));
		expect([clip, off < 0.03]).toEqual([clip, true]);
	}
	expect(reel.rows.byteLength).toBeLessThan(1_000_000);
});

const roof = {
	...game('bell').manifest,
	place: { at: [100, -40], up: 12, turn: 0.7, size: [10, 5, 20], floor: true, walls: true }
} as Manifest;

test('a place lies where its manifest says, and a roof can be stood on', async () => {
	const at = toCity(roof.place, 3, -8);
	const back = toPlace(roof.place, at.x, at.z);
	expect([back.x, back.z].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([3, -8]);
	// Clockwise from above: what is right of the middle goes south.
	expect(toCity(roof.place, 1, 0).z).toBeGreaterThan(-40);
	const floors = floorsOf([roof], () => 500);
	const y = 512;
	expect(floors.floor(at.x, y + 0.1, at.z)).toBe(y);
	expect(floors.free(at.x, y, at.z)).toBe(true);
	expect(floors.floor(at.x, 500, at.z)).toBeNull();
	expect(floors.free(at.x, 500, at.z)).toBeNull();
	// The post in the middle, and the fence round the roof.
	expect(floors.free(100, y, -40)).toBe(false);
	const edge = toCity(roof.place, 4.9, 0);
	expect(floors.free(edge.x, y, edge.z)).toBe(false);
	const [post] = bodiesOf([roof], () => 500);
	expect(post).toMatchObject({ what: 'post', low: 511.8 });
	const m = await groundOf(roof, 5, () => 500);
	expect(Math.max(...m.subarray(8))).toBeCloseTo(2.2, 5);
});

test('while nobody is near, games cost a page nothing it could measure', () => {
	const room = () => import('../modules/play/room');
	const files = { player: 'x', quickjs: 'x', games: { bell: 'x' }, room };
	const list = Array.from({ length: 40 }, () => roof);
	const playing = new Playing({ height: () => 500, files }, list);
	const camera = new PerspectiveCamera();
	camera.position.set(400, 502, 0);
	const air = airFor('summer', 'clear', 12, sunAt(DAY.summer, 12));
	const began = performance.now();
	for (let i = 0; i < 6000; i++) playing.update({ dt: 1 / 60, camera, above: 2, air });
	expect((performance.now() - began) / 6000).toBeLessThan(0.02);
	expect(playing.rooms).toEqual([]);
	expect(playing.object.children).toEqual([]);
});

test('every sound is short, begins softly and is never too loud', () => {
	for (const name of SOUNDS) {
		const wave = waveOf(name, 24000);
		expect(wave.length).toBeLessThan(24000 * 2.5);
		const most = wave.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
		expect([name, most > 0.08 && most < 1.6]).toEqual([name, true]);
		expect(Math.abs(wave[0]!)).toBeLessThan(0.05);
	}
	expect(MATERIALS.length).toBeLessThan(200);
});
