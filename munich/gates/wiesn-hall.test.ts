// The insides of the festival tents as they are built: closed all round but for the doors, nothing
// under the floor or through the canvas, nothing in the way of a walker who is told it is free,
// tables of the real size, lamps that hang from something, and a cost that a phone survives.
import { describe, expect, test } from 'bun:test';
import { PerspectiveCamera, Vector3, type WebGLRenderer } from 'three';
import type { Frame } from '../engine/part';
import { Halls } from '../engine/wiesn/inside';
import { furnish } from '../engine/wiesn/inside/hall';
import { canvas } from '../engine/wiesn/inside/hall/ceiling';
import { type Loam, STUFF } from '../engine/wiesn/inside/hall/clay';
import { clerestory } from '../engine/wiesn/inside/hall/frame';
import { lampsUp } from '../engine/wiesn/inside/hall/light';
import { mapOf } from '../engine/wiesn/inside/hall/map';
import { shell } from '../engine/wiesn/inside/hall/shell';
import { Stock } from '../engine/wiesn/inside/hall/stock';
import {
	free,
	FLOOR,
	type Hall,
	hallOf,
	hullAt,
	PORCH,
	TABLE,
	wayIn
} from '../engine/wiesn/inside/plan';
import { atOnce } from '../engine/wiesn/look/steps';
import { SETBACK, TENTS } from '../engine/wiesn/site';

const made = TENTS.map((t) => {
	const hall = hallOf(t);
	const stock = new Stock();
	const steps = [...furnish(hall, stock)].length;
	return { hall, stock, steps };
});
type Made = (typeof made)[number];
const each = (name: string, check: (m: Made) => void) =>
	test(name, () => {
		for (const m of made) check(m);
	});
/** Where a ray from a place first meets the shell of a hall: metres, or null when it gets out. */
function meets(faces: Float32Array, from: Vector3, way: Vector3): number | null {
	let best: number | null = null;
	const [x, y, z, e, f, p, q, t] = Array.from({ length: 8 }, () => new Vector3()) as V8;
	for (let i = 0; i < faces.length; i += 9) {
		e.subVectors(y.fromArray(faces, i + 3), x.fromArray(faces, i));
		f.subVectors(z.fromArray(faces, i + 6), x);
		p.crossVectors(way, f);
		const det = e.dot(p);
		if (Math.abs(det) < 1e-9) continue;
		t.subVectors(from, x);
		const u = t.dot(p) / det;
		if (u < 0 || u > 1) continue;
		q.crossVectors(t, e);
		const v = way.dot(q) / det;
		if (v < 0 || u + v > 1) continue;
		const far = f.dot(q) / det;
		if (far > 0.001 && (best === null || far < best)) best = far;
	}
	return best;
}
type V8 = [Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3];
/** Walls, floor, canvas and the upright strip in it: what has to keep the light in by itself. */
function closing(hall: Hall): Float32Array {
	const out: number[] = [];
	const add = (c: Loam, z = 0) => {
		for (const i of c.index) out.push(c.p[i * 3]!, c.p[i * 3 + 1]!, c.p[i * 3 + 2]! + z);
	};
	add(shell(hall));
	add(canvas(hall));
	const strip = clerestory(hall, -hall.ribs[1]!);
	for (const z of hall.ribs.slice(0, -1)) add(strip, z);
	return new Float32Array(out);
}

describe('a hall is closed', () => {
	each(
		'all of it stays under the canvas, between the walls and off the gravel',
		({ hall, stock }) => {
			for (const p of stock.corners()) {
				const over = p.y - hullAt(hall.tent, p.x);
				if (over > 0.16)
					throw new Error(`${hall.tent.name}: ${p.toArray().join()} is ${over} over`);
				expect(p.y).toBeGreaterThan(-0.15);
			}
			const box = stock.bounds();
			expect(box.wide).toBeLessThanOrEqual(hall.tent.wide / 2);
			expect(box.near).toBeLessThan(0.5);
			expect(box.far).toBeGreaterThanOrEqual(-hall.tent.deep - 0.01);
		}
	);
	test('no look finds a gap: every ray ends at a wall, and only through a door one sees out', () => {
		for (const { hall } of made) {
			const faces = closing(hall);
			const from = new Vector3(1.2, 1.7, hall.room.z1 - 14);
			for (let i = 0; i < 400; i++) {
				const [turn, up] = [i * 2.399, Math.asin(((i + 0.5) / 400) * 1.7 - 0.7)];
				const way = new Vector3(
					Math.cos(turn) * Math.cos(up),
					Math.sin(up),
					Math.sin(turn) * Math.cos(up)
				);
				const at = from.clone().addScaledVector(way, (hall.room.z1 - from.z) / way.z);
				const door =
					way.z > 0 && hall.doors.some((d) => Math.abs(at.x - d.x) < d.wide / 2 && at.y < d.high);
				const far = meets(faces, from, way);
				if (!door && (far === null || far > 100))
					throw new Error(`${hall.tent.name}: a gap towards ${way.toArray().join()}`);
			}
		}
	});
	each('the way in is open: nothing stands in the three doors', ({ hall, stock }) => {
		for (const p of stock.corners())
			for (const d of hall.doors)
				if (p.z > -PORCH + 0.05 && p.z < -0.5 && p.y > FLOOR + 0.02 && p.y < d.high - d.wide * 0.4)
					expect(Math.abs(p.x - d.x)).toBeGreaterThan(d.wide / 2 - 0.25);
		for (const [x, z] of wayIn(hall).slice(1)) expect(free(hall, x, FLOOR, z)).toBe(true);
	});
});

describe('what stands in it', () => {
	each('tables have the height and the size of the plan', ({ hall, stock }) => {
		let [seen, wrong] = [0, 0];
		for (const { p, code } of stock.told()) {
			if (code !== STUFF.table) continue;
			seen++;
			const floor = p.y > 3 ? 3.06 : FLOOR;
			if (p.y - floor > TABLE.high + 0.002 || p.y - floor < TABLE.high - TABLE.thick - 0.002)
				wrong++;
		}
		expect(seen).toBeGreaterThan(hall.tables.length * 20);
		expect(wrong).toBe(0);
	});
	each('leaves room for heads: nothing hangs lower than 2.1 m over an aisle', ({ hall, stock }) => {
		const [middle] = hall.aisles;
		for (const { p, code } of stock.told()) {
			if (code === STUFF.floor || p.y < FLOOR + 0.05 || p.y > 2.1) continue;
			const { x0, x1, z0, z1 } = middle!;
			if (Math.hypot(p.x, p.z - hall.band.z) < hall.band.pit) continue;
			const steps = hall.band.steps.foot - 1.5;
			if (p.x < x0 + 0.35 || p.x > x1 - 0.35 || p.z < z0 + 1 || p.z > z1 - 1) continue;
			if (p.z < hall.band.z && p.z > steps) continue;
			throw new Error(`${hall.tent.name}: ${code} hangs at ${p.toArray().join()}`);
		}
	});
});

describe('what it costs', () => {
	each(
		'is less than half a million triangles from anywhere, in one draw call',
		({ hall, stock }) => {
			for (const [x, y, z] of [
				[0.6, 1.7, -10],
				[3, 1.7, hall.band.z + 8],
				[-hall.edge - 0.6, 4.7, hall.band.z],
				[hall.edge - 1, 1.7, hall.band.z]
			] as const) {
				expect(stock.triangles(new Vector3(x, y, z))).toBeLessThan(500_000);
				// On a weak machine all distances are halved.
				expect(stock.triangles(new Vector3(x, y, z), 0.5)).toBeLessThan(330_000);
			}
			expect(stock.count).toBeLessThan(2600);
		}
	);
	each('is made in many small steps', ({ steps }) => expect(steps).toBeGreaterThan(60));
	test('the map of a hall fits into a megabyte and is brightest where lamps hang', () => {
		for (const { hall } of made.slice(0, 2)) {
			const { image } = atOnce(mapOf(hall));
			const data = image.data as Uint8Array;
			expect(data.length).toBeLessThan(1_000_000);
			const light = (x: number, z: number) =>
				data[(Math.floor(-z / 0.25) * image.width + Math.floor((x + hall.half) / 0.25)) * 4 + 3]! /
				255;
			expect(light(2, hall.band.z + 12)).toBeGreaterThan(0.45);
			expect(light(hall.half - 1, hall.band.z)).toBeLessThan(light(2, hall.band.z + 12));
		}
	});
});

describe('halls come and go with the viewer', () => {
	const frame = (x: number, z: number) => {
		const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 9000);
		camera.position.set(x, 1.7, z);
		camera.updateMatrixWorld();
		const air = { cover: 0.2, fog: 0, hour: 15, night: 0 };
		const sun = { altitude: 30, dir: [0.4, 0.6, 0.5] };
		return { camera, air, sun, time: 5, dt: 0, quality: 'high' } as unknown as Frame;
	};
	test('one is made before its door, two stay at most, all go with whoever leaves', () => {
		const halls = new Halls({} as WebGLRenderer, () => 0);
		const doors = [new Vector3(), new Vector3(), new Vector3()];
		const open = () => {
			halls.doors(doors);
			return doors.filter((d) => d.z === 1).length;
		};
		const before = (n: number) => {
			const { side, b } = TENTS[n]!;
			const a = side * (SETBACK - 12);
			halls.update(frame(a, b), a, b, 0.5, true);
			return open();
		};
		expect(open()).toBe(0);
		expect(before(0)).toBe(1);
		expect(halls.object.children).toHaveLength(1);
		for (const n of [1, 2, 3, 4]) expect(before(n)).toBeLessThanOrEqual(2);
		halls.update(frame(0, 900), 0, 900, 0.5, true);
		expect(open()).toBe(0);
		expect(halls.object.children).toHaveLength(0);
	});
	test('without a cut it takes many frames, and nothing half made is shown', () => {
		const halls = new Halls({} as WebGLRenderer, () => 0);
		const { side, b } = TENTS[0]!;
		const a = side * (SETBACK - 12);
		let n = 0;
		while (!halls.object.children.length && n < 5000) {
			halls.update(frame(a, b), a, b, 0.5);
			n++;
		}
		expect(n).toBeGreaterThan(20);
		expect(n).toBeLessThan(1200);
		halls.dispose();
	});
});

test('the lamps are up at dusk, down after closing and never jump', () => {
	expect(lampsUp(21, 1)).toBe(1);
	expect(lampsUp(15, 0)).toBeLessThan(0.6);
	expect(lampsUp(4, 1)).toBeLessThan(0.1);
	for (let h = 9; h < 23.7; h += 0.05)
		expect(Math.abs(lampsUp(h + 0.05, 0) - lampsUp(h, 0))).toBeLessThan(0.05);
});
