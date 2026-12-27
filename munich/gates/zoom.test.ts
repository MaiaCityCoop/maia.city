// The one zoom: from the skyline to the street without a jump, without a wall in the face.
import { expect, test } from 'bun:test';
import { Walls } from '../city/outlines';
import { EYE, move, pinched, place, settle, WALK, type View } from '../engine/zoom';
import { ground, outlines } from './read';

const height = ground();
const walls = new Walls(outlines().list);
const start: View = { x: 0, z: 0, zoom: 1, yaw: 0.6, tilt: 0 };

test('zoomed right in you stand at eye level, zoomed out you see the city', () => {
	const near = place({ ...start, zoom: 0 }, height, walls);
	expect(near.eye[1] - height(0, 0)).toBeCloseTo(EYE, 2);
	expect(Math.abs(near.look[1] - near.eye[1])).toBeLessThan(0.01);
	const far = place(start, height, walls);
	expect(far.eye[1]).toBeGreaterThan(1500);
});

test('the zoom never jumps: a small turn of the wheel is a small move', () => {
	for (let zoom = 0; zoom < 1; zoom += 0.002) {
		const a = place({ ...start, zoom }, height);
		const b = place({ ...start, zoom: zoom + 0.002 }, height);
		const step = Math.hypot(...a.eye.map((v, i) => v - b.eye[i]!));
		const away = Math.hypot(a.eye[0], a.eye[1] - height(0, 0), a.eye[2]);
		expect(step).toBeLessThan(0.05 + away * 0.03);
	}
});

test('the zoom goes back the way it came', () => {
	let zoom = 0.2;
	for (let i = 0; i < 100; i++) zoom = pinched(zoom, 0.985);
	expect(zoom).toBeGreaterThan(0.6);
	for (let i = 0; i < 100; i++) zoom = pinched(zoom, 1 / 0.985);
	expect(zoom).toBeCloseTo(0.2, 1);
});

test('over a hundred places the camera is never inside a building', () => {
	const inside: string[] = [];
	for (let i = 0; i < 100; i++) {
		const x = ((i * 37) % 160) * 10 - 800;
		const z = ((i * 53) % 160) * 10 - 800;
		for (let zoom = WALK; zoom <= 1; zoom += 0.04) {
			const { eye } = place({ x, z, zoom, yaw: i, tilt: 0 }, height, walls);
			const roof = walls.roof(eye[0], eye[2]);
			if (roof !== null && eye[1] < roof) inside.push(`${x},${z}@${zoom.toFixed(2)}`);
		}
	}
	expect(inside).toEqual([]);
});

test('a walker is stopped by walls and lands in the open', () => {
	let view: View = settle({ ...start, zoom: 0, x: 40, z: -40 }, walls);
	expect(walls.blocks(view.x, view.z)).toBe(false);
	for (let i = 0; i < 4000; i++) {
		view = move({ ...view, yaw: view.yaw + (i % 90 === 0 ? 1.1 : 0) }, 1, 0, 1 / 30, true, walls);
		if (walls.blocks(view.x, view.z)) throw new Error(`in a wall at ${view.x}, ${view.z}`);
	}
	expect(Math.hypot(view.x - 40, view.z + 40)).toBeGreaterThan(5);
});
