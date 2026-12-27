// The landmarks against the world outside them: published heights, the outlines on the map, a
// walker who goes through the gates, and the share of the frame they may cost.
import { expect, test } from 'bun:test';
import {
	Raycaster,
	Vector3,
	Mesh,
	MeshBasicMaterial,
	DoubleSide,
	type BufferGeometry
} from 'three';
import { Walls, within, type Outline } from '../city/outlines';
import { nearby } from '../engine/landmarks/detail';
import { FAMOUS } from '../engine/landmarks/famous';
import { Clay } from '../engine/landmarks/kit/clay';
import type { Way } from '../engine/landmarks/kit/fort';
import { MODELS } from '../engine/landmarks/models';
import type { Model } from '../engine/landmarks/models/model';
import { openPassages, WAYS } from '../engine/landmarks/passages';
import { bodiesOf, PATCHES, replaced } from '../engine/landmarks/replaced';
import { ground, outlines } from './read';

const height = ground();
const { list } = outlines();

function shape(models: readonly Model[], detail: 0 | 1): BufferGeometry {
	const clay = new Clay(detail);
	for (const m of models) m.make(clay, height);
	return clay.geometry();
}
/** Everything that belongs to a building: the Rathaus is one, though it comes in two models. */
const mould = (name: string, detail: 0 | 1) =>
	shape(
		MODELS.filter((m) => m.name.startsWith(name)),
		detail
	);
const near = new Map(MODELS.map((m) => [m.name, shape([m], 1)]));
const far = new Map(MODELS.map((m) => [m.name, shape([m], 0)]));
const triangles = (g: BufferGeometry) => g.index!.count / 3;

/** Metres from a point to the nearest of some outlines; nothing when it lies in one. */
function off(bodies: readonly Outline[], x: number, z: number): number {
	let best = Infinity;
	for (const { ring } of bodies) {
		if (within(ring, x, z)) return 0;
		ring.forEach(([ax, az], i) => {
			const [bx, bz] = ring[(i + 1) % ring.length]!;
			const l = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
			const t = Math.min(Math.max(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l, 0), 1);
			best = Math.min(best, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z));
		});
	}
	return best;
}

/** The triangles of a model on the plan, each with the box around it. */
function plan(g: BufferGeometry): { ring: [number, number][]; box: number[] }[] {
	const at = g.attributes.position!;
	const index = g.index!;
	return Array.from({ length: index.count / 3 }, (_, i) => {
		const ring = [0, 1, 2].map((k): [number, number] => {
			const v = index.getX(i * 3 + k);
			return [at.getX(v), at.getZ(v)];
		});
		const [us, vs] = [ring.map(([u]) => u), ring.map(([, v]) => v)];
		return { ring, box: [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)] };
	});
}

/** Metres on the plan from a point to the nearest triangle of a model. */
function uncovered(triangles: ReturnType<typeof plan>, [x, z]: [number, number]): number {
	let best = Infinity;
	for (const { ring, box } of triangles) {
		if (box[0]! > x + best || box[1]! < x - best || box[2]! > z + best || box[3]! < z - best)
			continue;
		best = Math.min(best, off([{ ring } as Outline], x, z));
		if (best === 0) return 0;
	}
	return best;
}

/** Published heights in metres, with a point under each tip and the ground it is measured from. */
const TIPS: [name: string, metres: number, x: number, z: number, r: number][] = [
	['Frauenkirche', 98.57, -190, -146, 12],
	['Frauenkirche', 98.45, -190, -113, 12],
	['Neues Rathaus', 85, 0.1, -10.9, 8],
	['Alter Peter', 91, 6.65, 94.95, 5],
	['Theatinerkirche', 71, 73, -522.5, 8],
	['Theatinerkirche', 66, 115.8, -534.2, 6],
	['Altes Rathaus', 56, 101.7, 80.5, 6],
	['Mariensäule', 11.6, 3.4, 22.6, 2],
	['Isartor', 38, 457.6, 240, 6],
	['Staatskanzlei', 52, 536.5, -548, 9],
	...FAMOUS.flatMap(({ patch, tips = [] }) =>
		tips.map((t): [string, number, number, number, number] => [
			patch.name,
			t.metres,
			t.x,
			t.z,
			t.within
		])
	)
];

/** What stops a walker on a way through a gate: a wall on the map, or stone in the model. */
function stops(walls: Walls, mesh: Mesh, { from, to, wide }: Way): string[] {
	const found = wide < 2 ? [`only ${wide} m wide`] : [];
	const a = new Vector3(from[0], 0, from[1]);
	const along = new Vector3(to[0], 0, to[1]).sub(a);
	const length = along.length();
	along.normalize();
	for (let d = 0; d <= length; d += 0.25)
		if (walls.blocks(a.x + along.x * d, a.z + along.z * d)) found.push(`a wall ${d} m in`);
	for (const up of [0.6, 1.4, 2.1])
		for (const side of [-0.35, 0, 0.35]) {
			const eye = new Vector3(a.x - along.z * side * wide, 0, a.z + along.x * side * wide);
			eye.y = height(eye.x, eye.z) + up;
			const hit = new Raycaster(eye, along, 0, length).intersectObject(mesh)[0];
			if (hit) found.push(`stone ${hit.distance.toFixed(1)} m in, ${up} m up`);
		}
	return found;
}

test('landmarks: towers and domes are as high as published, within two in a hundred', () => {
	const wrong: string[] = [];
	for (const [name, metres, x, z, r] of TIPS) {
		const model = MODELS.find((m) => m.name.startsWith(name))!;
		const at = near.get(model.name)!.attributes.position!;
		let top = -Infinity;
		for (let i = 0; i < at.count; i++)
			if (Math.hypot(at.getX(i) - x, at.getZ(i) - z) < r) top = Math.max(top, at.getY(i));
		const high = top - height(x, z);
		if (!(Math.abs(high / metres - 1) < 0.02)) wrong.push(`${name}: ${high} for ${metres}`);
	}
	expect(wrong).toEqual([]);
});

test('landmarks: every model stands on its outline on the map, within four metres', () => {
	const wrong: string[] = [];
	for (const name of new Set(PATCHES.map((p) => p.name))) {
		const bodies = bodiesOf(name, list);
		if (!bodies.length) wrong.push(`${name}: nothing on the map`);
		const at = mould(name, 1).attributes.position!;
		const plain = plan(mould(name, 0));
		let out = 0;
		// Many corners share a place on the plan; each place is asked once.
		const places = new Set<string>();
		for (let i = 0; i < at.count; i++)
			places.add(`${at.getX(i).toFixed(1)},${at.getZ(i).toFixed(1)}`);
		for (const place of places) {
			const [x, z] = place.split(',').map(Number);
			out = Math.max(out, off(bodies, x!, z!));
		}
		const bare = Math.max(...bodies.flatMap((b) => b.ring).map((p) => uncovered(plain, p)));
		if (out > 4) wrong.push(`${name}: reaches ${out.toFixed(1)} m past its outline`);
		if (bare > 4) wrong.push(`${name}: leaves ${bare.toFixed(1)} m of its outline bare`);
	}
	expect(wrong).toEqual([]);
}, 30_000);

test('landmarks: whoever comes to any part of one meets its walls, for they are cut from its middle', () => {
	// Bodies are cut within a landmark's reach and 24 metres more (engine/mould). A part that lies
	// further out is a house one walks through, as the one beside the university was.
	const out = MODELS.flatMap(({ name, at: [x, z], reach }) => {
		const { array } = near.get(name)!.attributes.position!;
		let far = 0;
		for (let i = 0; i < array.length; i += 3)
			far = Math.max(far, Math.hypot(array[i]! - x, array[i + 2]! - z));
		return far < reach + 20 ? [] : [`${name}: ${far.toFixed(0)} m from its middle, not ${reach}`];
	});
	expect(out).toEqual([]);
});

test('landmarks: one can walk through the gates: nothing hangs in the way and no wall stops one', () => {
	const wrong: string[] = [];
	const own = outlines().list;
	const walls = new Walls(own);
	const shut = Object.values(WAYS)
		.flat()
		.filter(({ from, to }) => {
			return walls.blocks((from[0] + to[0]) / 2, (from[1] + to[1]) / 2);
		}).length;
	expect(shut).toBeGreaterThan(8);
	const plain = [...replaced(own)];
	openPassages(own);
	expect([...replaced(own)]).toEqual(plain);
	// The people's plan reads the first corner of every outline, so none may lose them all.
	expect(own.filter((o) => o.ring.length < 3)).toEqual([]);
	for (const [name, ways] of Object.entries(WAYS)) {
		const mesh = new Mesh(mould(name, 1), new MeshBasicMaterial({ side: DoubleSide }));
		ways.forEach((way, k) =>
			wrong.push(...stops(walls, mesh, way).map((w) => `${name} ${k}: ${w}`))
		);
	}
	expect(wrong).toEqual([]);
});

test('landmarks: they stay inside their share of the frame, from the street and from the sky', () => {
	for (const [name, g] of [...near, ...far])
		expect(`${name} ${triangles(g) > 200}`).toBe(`${name} true`);
	const skyline = [...far.values()].reduce((sum, g) => sum + triangles(g), 0);
	expect(skyline).toBeLessThan(120_000);
	let worst = 0;
	for (let x = -700; x <= 700; x += 50)
		for (let z = -1700; z <= 450; z += 50) {
			const eye = new Vector3(x, 2, z);
			const sum = MODELS.reduce(
				(n, m) => n + triangles((nearby(eye, m, 'high') ? near : far).get(m.name)!),
				0
			);
			worst = Math.max(worst, sum);
		}
	// The share is half a million with shadows, which draw much of it again. Rendered with and
	// without the landmarks, this corner came to 451 000 and Marienplatz to 410 000.
	expect(worst).toBeLessThan(300_000);
	expect(worst).toBeGreaterThan(50_000);
	console.log(`landmarks: skyline ${skyline} triangles, worst street corner ${worst}`);
});
