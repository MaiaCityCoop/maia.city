// The faces of the houses against what is known of real ones: window and storey sizes, the map's own
// outlines, the frame's budget. Everything measured here is what the shader is given to draw.
import { expect, test } from 'bun:test';
import {
	Frustum,
	Group,
	type InstancedMesh,
	Matrix4,
	type Mesh,
	PerspectiveCamera,
	Scene,
	Vector3
} from 'three';
import { readOutlines, Walls, within } from '../city/outlines';
import { buildFacades } from '../engine/facades';
import { Blocks } from '../engine/facades/blocks';
import { dice } from '../engine/facades/dice';
import { type House, readHouses } from '../engine/facades/houses';
import { type Front, frontsOf } from '../engine/facades/layout';
import { floorAt, holesOf } from '../engine/facades/rhythm';
import { STYLES } from '../engine/facades/styles';
import type { Frame } from '../engine/part';
import type { Kit } from '../engine/parts';
import { Plan } from '../engine/render/plan';
import { DAY, sunAt } from '../engine/sun';
import { place } from '../engine/zoom';
import { asset, ground } from './read';

const buildings = asset('buildings');
const houses = readHouses(buildings.arrays);
const core = houses.filter((h) => h.core);
const outlines = readOutlines(buildings.arrays);
const walls = new Walls(outlines);
const windowed = (list: House[]) =>
	list.flatMap((h) => frontsOf(h).map((f) => [h, f] as const)).filter(([, f]) => f.grid.columns);

/** The middle of each window of a front, a little way out from the wall. */
function* windowsOf(h: House, f: Front, out: number) {
	for (const { u, y, hy } of holesOf(f.grid)) {
		let from = 0;
		const s = f.stretches.find((p) => (from += p.length) >= u) ?? f.stretches.at(-1)!;
		const t = (u - (from - s.length)) / s.length;
		const x = s.ax + (s.bx - s.ax) * t + ((s.bz - s.az) / s.length) * out;
		const z = s.az + (s.bz - s.az) * t - ((s.bx - s.ax) / s.length) * out;
		const middle = h.base + h.bottom + y;
		yield { x, z, low: middle - hy, high: middle + hy };
	}
}

test('every building of the centre has a style, and no style rules them all', () => {
	const share = new Map(STYLES.map((s) => [s, 0]));
	for (const h of core) share.set(h.style, share.get(h.style)! + 1 / core.length);
	expect(core.length).toBeGreaterThan(3000);
	expect([...share.values()].reduce((a, b) => a + b)).toBeCloseTo(1, 6);
	expect(Math.min(...share.values())).toBeGreaterThan(0);
	expect(Math.max(...share.values())).toBeLessThan(0.5);
});

test('windows and storeys of the plastered houses have real sizes', () => {
	const old = core.filter((h) => ['rich', 'plain', 'rebuilt'].includes(h.style));
	const list = windowed(old).filter(([, f]) => f.grid.storeys > 0);
	expect(list.length).toBeGreaterThan(2000);
	const off = list.filter(([, { grid }]) => {
		const [w, h] = [grid.window[0] * 2, grid.window[1] * 2];
		const fits = w > 0.85 && w < 1.5 && h > 1.15 && h < 2.3 && h > w * 0.85;
		return !fits || grid.storey < 2.55 || grid.storey > 4.7 || grid.bay < w + 0.3;
	});
	expect(off.length).toBe(0);
	// The ground floor is the highest one in Munich's streets.
	const ground = list.map(([, f]) => f.grid.ground).sort((a, b) => a - b);
	expect(ground[list.length >> 1]!).toBeGreaterThan(3.4);
});

test('no window is cut by a corner of its house', () => {
	const cut = windowed(houses).filter(
		([, { grid, length }]) =>
			grid.margin < 0.24 || grid.margin * 2 + grid.columns * grid.bay > length + 0.01
	);
	expect(cut.length).toBe(0);
	const bent = windowed(core).filter(([, f]) =>
		f.stretches.some((s, i) => {
			const next = f.stretches[i + 1];
			if (!next) return false;
			const turn = Math.abs(
				Math.atan2(next.bz - next.az, next.bx - next.ax) - Math.atan2(s.bz - s.az, s.bx - s.ax)
			);
			return Math.min(turn, Math.PI * 2 - turn) > (7.5 * Math.PI) / 180;
		})
	);
	expect(bent.length).toBe(0);
});

test('every window keeps to its storey and leaves wall to the next one', () => {
	const old = core.filter((h) => ['rich', 'plain', 'rebuilt'].includes(h.style));
	let windows = 0;
	for (const [h, { grid, length }] of windowed(old)) {
		if (!grid.storeys) continue;
		const rows = new Map<number, { u: number; hx: number }[]>();
		for (const { u, y, hx, hy, c, k } of holesOf(grid)) {
			windows++;
			const stairs = c === grid.rhythm.stairs;
			const lift = stairs ? grid.rhythm.rise[1] / 2 : 0;
			const [floor, ceiling] = [floorAt(grid, k) + lift, floorAt(grid, k + 1) + lift];
			if (hx < 0.3 || hx > 1.2 || hy < 0.4 || y - hy < floor + 0.3 || y + hy > ceiling - 0.2)
				throw new Error(`house ${h.i}: window ${c}/${k} of ${hx} x ${hy} at ${y - floor}`);
			if (u - hx < 0.2 || u + hx > length - 0.2) throw new Error(`house ${h.i}: ${c} is cut`);
			if (!stairs) rows.set(k, [...(rows.get(k) ?? []), { u, hx }]);
		}
		for (const row of rows.values())
			row.forEach((w, i) => {
				const next = row[i + 1];
				if (next && next.u - next.hx - w.u - w.hx < 0.28)
					throw new Error(`house ${h.i}: ${next.u - next.hx - w.u - w.hx} m between windows`);
			});
		const { rise } = grid.rhythm;
		if (Math.min(...rise) < 2.5) throw new Error(`house ${h.i}: rooms of ${Math.min(...rise)} m`);
	}
	expect(windows).toBeGreaterThan(60_000);
});

test('houses side by side do not wear the same rows of windows', () => {
	const old = core.filter((h) => ['rich', 'plain', 'rebuilt'].includes(h.style));
	const fronts = windowed(old).filter(([, f]) => f.facing !== 'yard' && f.grid.storeys > 1);
	let pairs = 0;
	let alike = 0;
	for (const [h, f] of fronts) {
		const end = f.stretches.at(-1)!;
		const next = fronts.find(
			([o, g]) =>
				o !== h && Math.hypot(g.stretches[0]!.ax - end.bx, g.stretches[0]!.az - end.bz) < 0.5
		);
		if (!next) continue;
		pairs++;
		const look = ({ grid }: Front) => {
			const row = [...holesOf(grid)].filter(({ k }) => k === 2);
			return [row[0]?.y ?? 0, row[0]?.hy ?? 0, row[0]?.hx ?? 0, row[1]?.hx ?? 0, grid.bay];
		};
		const [mine, other] = [look(f), look(next[1])];
		// Heights a hand apart, widths two fingers: that is seen from across the street.
		const far = mine.map((v, i) => Math.abs(v - other[i]!) / [0.12, 0.05, 0.04, 0.04, 0.12][i]!);
		if (far.filter((d) => d > 1).length < 2) alike++;
	}
	expect(pairs).toBeGreaterThan(300);
	expect(alike / pairs).toBeLessThan(0.12);
});

test('no window looks into the wall of the next house', () => {
	let all = 0;
	let blocked = 0;
	const boxed = outlines.map((o) => {
		const [xs, zs] = [o.ring.map((p) => p[0]), o.ring.map((p) => p[1])];
		return {
			o,
			x0: Math.min(...xs),
			x1: Math.max(...xs),
			z0: Math.min(...zs),
			z1: Math.max(...zs)
		};
	});
	for (const [h, f] of windowed(core))
		for (const w of windowsOf(h, f, 0.3)) {
			all++;
			const roof = walls.roof(w.x, w.z);
			const middle = (w.low + w.high) / 2;
			// The house's own courtyard counts as its outline too, so ask who it is that stands there.
			if (roof === null || roof < middle + 3) continue;
			const other = boxed.some(
				({ o, x0, x1, z0, z1 }) =>
					w.x > x0 &&
					w.x < x1 &&
					w.z > z0 &&
					w.z < z1 &&
					o.i !== h.i &&
					o.base + o.top > middle + 3 &&
					within(o.ring, w.x, w.z)
			);
			if (other) blocked++;
		}
	expect(all).toBeGreaterThan(40000);
	expect(blocked / all).toBeLessThan(0.01);
}, 20_000);

test('the pedestrian zone has shops, the back yards have none', () => {
	const near = (f: Front, x: number, z: number) =>
		Math.hypot(f.stretches[0]!.ax - x, f.stretches[0]!.az - z) < 90;
	const fronts = core.flatMap(frontsOf);
	// Kaufingerstrasse, half way along.
	const street = fronts.filter((f) => near(f, -200, -45) && f.facing === 'shops' && f.length > 4);
	expect(street.length).toBeGreaterThan(8);
	expect(street.filter((f) => f.grid.shops).length / street.length).toBeGreaterThan(0.8);
	expect(fronts.filter((f) => f.facing === 'yard' && f.grid.shops).length).toBe(0);
});

test('the dice fall as in the shader', () => {
	// Worked out by hand from the shader's integer steps, with 32-bit overflow.
	const step = (v: bigint) => (v * 1664525n + 1013904223n) & 0xffffffffn;
	let [x, y, z] = [512n + 200n, 512n + 1n, 512n + 5n].map(step) as [bigint, bigint, bigint];
	const cut = (v: bigint) => v & 0xffffffffn;
	const stir = () => {
		x = cut(x + y * z);
		y = cut(y + z * x);
		z = cut(z + x * y);
	};
	stir();
	[x, y, z] = [x ^ (x >> 16n), y ^ (y >> 16n), z ^ (z >> 16n)];
	stir();
	const want = [x, y, z].map((v) => Number(v >> 8n) / 16777216);
	expect(dice(200, 1, 5)).toEqual(want as [number, number, number]);
});

test('the houses fit their share of the frame and are never drawn twice', () => {
	const scene = new Scene();
	const blocks = new Blocks(buildings.arrays, (i) => i === 5);
	scene.add(blocks);
	const part = buildFacades({ baked: { buildings }, scene } as unknown as Kit);
	scene.add(part.object);
	const meshes = part.object.children as (Mesh | InstancedMesh)[];
	const triangles = meshes.reduce((n, m) => n + m.geometry.index!.count / 3, 0);
	expect(triangles).toBeGreaterThan(600_000);
	// Per house, for the city grows: Giesing alone brought 4,600. What of it a frame draws, the next
	// test holds down.
	expect(triangles / (buildings.arrays.info!.length / 6)).toBeLessThan(44);
	expect(meshes.length).toBeLessThan(170);
	const plain = blocks.children.find((c) => c instanceof Group)!;
	scene.updateMatrixWorld();
	expect(plain.visible).toBe(false);
	part.object.visible = false;
	scene.updateMatrixWorld();
	expect(plain.visible).toBe(true);
	// The landmark's own body is among the plain ones only.
	expect(plain.children.length).toBe(blocks.geometries.length + 1);
	part.dispose();
}, 20_000);

test('an average frame of a walk and of a flight over the roofs stays within the budget', () => {
	const part = buildFacades({ baked: { buildings }, scene: new Scene() } as unknown as Kit);
	const meshes = part.object.children as Mesh[];
	for (const { geometry } of meshes) geometry.computeBoundingSphere();
	const height = ground();
	const sun = new Vector3(...sunAt(DAY.summer, 11).dir);
	const seen = (frustum: Frustum, shadow: boolean) => {
		const sum = { calls: 0, triangles: 0 };
		for (const m of meshes) {
			if (!m.visible || (shadow && !m.castShadow)) continue;
			if (!frustum.intersectsSphere(m.geometry.boundingSphere!)) continue;
			sum.calls++;
			sum.triangles += m.geometry.index!.count / 3;
		}
		return sum;
	};
	for (const zoom of [0, 0.3, 0.5, 0.7])
		for (let yaw = 0; yaw < Math.PI * 2; yaw += Math.PI / 4) {
			const { eye, look, fov } = place({ x: -180, z: -35, zoom, yaw, tilt: 0 }, height, walls);
			const camera = new PerspectiveCamera(fov, 16 / 9, 0.1, 20000);
			camera.position.set(...eye);
			camera.lookAt(...look);
			camera.updateMatrixWorld();
			const above = eye[1] - height(eye[0], eye[2]);
			part.update({ air: { hour: 12 }, camera, above } as unknown as Frame);
			const view = new Matrix4().multiplyMatrices(
				camera.projectionMatrix,
				camera.matrixWorldInverse
			);
			const plan = new Plan();
			plan.update(camera, above, 0, sun, 2048);
			// The near shadow map is drawn in every frame, the wider ones every 2, 6 and 40 frames.
			const often = [1, 1 / 2, 1 / 6, 1 / 40];
			const sum = seen(new Frustum().setFromProjectionMatrix(view), false);
			plan.cascades.forEach((c, i) => {
				const { calls, triangles } = seen(c.frustum, true);
				sum.calls += calls * often[i]!;
				sum.triangles += triangles * often[i]!;
			});
			expect(sum.triangles).toBeLessThan(1_200_000);
			expect(sum.triangles).toBeGreaterThan(200_000);
			expect(sum.calls).toBeLessThan(120);
		}
	part.dispose();
}, 20_000);
