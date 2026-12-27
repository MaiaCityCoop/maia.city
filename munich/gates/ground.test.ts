// The streets against what they are in Munich: the tram's gauge, the height of a kerb, carriageways
// that leave the houses standing, stones of a real size, and the share of the frame the ground may
// cost.
import { expect, test } from 'bun:test';
import {
	Color,
	DataTexture,
	type InstancedBufferGeometry,
	LOD,
	Mesh,
	MeshBasicMaterial,
	type Object3D
} from 'three';
import { CORE, inBox, type Pt } from '../city/geo';
import { Walls } from '../city/outlines';
import { Lawn } from '../engine/ground/grass';
import { FIELD, KERB, KINDS, type Kind, kindOf, LAYERS, LOWERED } from '../engine/ground/kinds';
import { meshes } from '../engine/ground/mesh';
import { pictures, SIDE } from '../engine/ground/pictures';
import { SLAB } from '../engine/ground/shader/tools';
import { asset, ground, outlines } from './read';

const WORDS = 9;
const baked = asset<{ squareMetres: Record<Kind, number> }>('ground');
const a = baked.arrays as Record<string, Int32Array>;

type Tri = [number, number, number, number, number, number];
type Piece = { kind: Kind; zone: number; x: number; z: number; size: number; tris: Tri[] };
const pieces: Piece[] = [];
for (let p = 0; p < a.pieces!.length; p += WORDS) {
	const [, zone, x, z, size, v0, , i0, n] = a.pieces!.subarray(p, p + WORDS);
	if (zone !== 1) continue;
	const tris: Tri[] = [];
	for (let i = i0!; i < i0! + n!; i += 3)
		tris.push(
			[0, 1, 2].flatMap((k) => {
				const v = (v0! + a.index![i + k]!) * 2;
				return [x! + (a.xz![v]! / 65535) * size!, z! + (a.xz![v + 1]! / 65535) * size!];
			}) as Tri
		);
	const kind = KINDS[a.kinds![p / WORDS]!]!.name as Kind;
	pieces.push({ kind, zone, x: x!, z: z!, size: size!, tris });
}
const cells = new Map<string, Piece[]>();
for (const p of pieces) {
	const key = `${p.x / 32},${p.z / 32}`;
	cells.set(key, [...(cells.get(key) ?? []), p]);
}

const holds = ([ax, az, bx, bz, cx, cz]: Tri, x: number, z: number): boolean => {
	const side = (px: number, pz: number, qx: number, qz: number) =>
		(qx - px) * (z - pz) - (qz - pz) * (x - px);
	const [u, v, w] = [side(ax, az, bx, bz), side(bx, bz, cx, cz), side(cx, cz, ax, az)];
	return (u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0);
};
/** What one stands on at a place of the centre. */
const underfoot = (x: number, z: number): Kind | undefined =>
	cells
		.get(`${Math.floor(x / 32)},${Math.floor(z / 32)}`)
		?.find((p) => p.tris.some((t) => holds(t, x, z)))?.kind;

type Street = { line: Pt[]; kind: string; name: string; width: number; oneway: boolean };
function streets(): Street[] {
	const { meta, arrays } = asset<{ kinds: string[]; names: string[] }>('streets');
	const { info, points } = arrays as { info: Uint16Array; points: Int32Array };
	const out: Street[] = [];
	for (let i = 0, at = 0; i < info.length; i += 5) {
		const [kind, name, width, oneway, count] = info.subarray(i, i + 5);
		const line = Array.from(
			{ length: count! },
			(_, k): Pt => [points[(at + k) * 2]! / 100, points[(at + k) * 2 + 1]! / 100]
		);
		at += count!;
		out.push({
			line,
			kind: meta.kinds[kind!]!,
			name: meta.names[name!]!,
			width: width! / 10,
			oneway: oneway === 1
		});
	}
	return out;
}
const all = streets();
const DRIVEN: Kind[] = ['road', 'lane', 'gutter', 'paint', 'redlane', 'trambed', 'steel', 'groove'];

test('the ground is paved, not empty, and the centre has every kind that makes it Munich', () => {
	const { squareMetres } = baked.meta;
	const least: [Kind, number][] = [
		['road', 200_000],
		['slabs', 60_000],
		['setts', 20_000],
		['kerb', 5_000],
		['steel', 1_000],
		['paint', 1_500],
		['river', 200_000]
	];
	expect(least.filter(([kind, area]) => !(squareMetres[kind] > area))).toEqual([]);
});

test('trams run on 1435 mm between the rails', () => {
	const trams = all.filter((s) => s.kind === 'rail-tram' && s.line.every((p) => inBox(...p, CORE)));
	const steel = (x: number, z: number) => /^steel/.test(underfoot(x, z) ?? '');
	const wrong: number[] = [];
	let measured = 0;
	for (const { line } of trams)
		for (let i = 1; i < line.length; i += 6) {
			const [p, q] = [line[i - 1]!, line[i]!];
			const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
			if (long < 1) continue;
			const [x, z] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
			const [nx, nz] = [-(q[1] - p[1]) / long, (q[0] - p[0]) / long];
			const inner = [-1, 1].map((side) => {
				for (let d = 0.68; d < 0.78; d += 0.001)
					if (steel(x + nx * d * side, z + nz * d * side)) return d;
				return Number.NaN;
			});
			measured++;
			if (!(Math.abs(inner[0]! + inner[1]! - 1.435) < 0.006)) wrong.push(inner[0]! + inner[1]!);
		}
	expect(measured).toBeGreaterThan(200);
	// Where two tracks cross, the other one's rail may be met first.
	expect(wrong.length / measured).toBeLessThan(0.05);
});

test('a kerb is 10 cm high, and lowered on both sides of every crossing', () => {
	expect(KERB).toBeCloseTo(0.1);
	const tops: [number, number, number][] = [];
	const kerb = kindOf('kerb');
	let [full, others] = [0, 0];
	for (let c = 0; c < a.stepCells!.length; c += 5) {
		const [x, z, size, first, count] = a.stepCells!.subarray(c, c + 5);
		if (!inBox(x! + 1, z! + 1, { minX: -900, minZ: -960, maxX: 900, maxZ: 830 })) continue;
		for (let s = first! * 4; s < (first! + count!) * 4; s += 4) {
			if (a.stepLift![s + 3] !== kerb) continue;
			const [low, high] = [a.stepLift![s]! - 128, a.stepLift![s + 1]! - 128];
			if (low !== -10) others++;
			else if (high === 0) full++;
			if (high <= -100 * (KERB - LOWERED) + 1)
				tops.push([
					x! + (a.stepXZ![s]! / 65535) * size!,
					z! + (a.stepXZ![s + 1]! / 65535) * size!,
					high
				]);
		}
	}
	expect(full).toBeGreaterThan(10_000);
	expect(others).toBe(0);
	let missing = 0;
	let sides = 0;
	for (let i = 0; i < a.crossings!.length; i += 5) {
		const [cx, cz, turn, width] = a.crossings!.subarray(i, i + 5);
		const angle = (turn! / 256) * Math.PI * 2;
		for (const side of [-1, 1]) {
			const x = cx! / 100 - Math.sin(angle) * (width! / 200) * side;
			const z = cz! / 100 + Math.cos(angle) * (width! / 200) * side;
			if (!inBox(x, z, { minX: -900, minZ: -960, maxX: 900, maxZ: 830 })) continue;
			// Where a tram's bed or another carriageway begins there is no kerb to lower.
			if (DRIVEN.includes(underfoot(x - Math.sin(angle) * side, z + Math.cos(angle) * side)!))
				continue;
			sides++;
			if (!tops.some((t) => Math.hypot(t[0] - x, t[1] - z) < 4)) missing++;
		}
	}
	expect(sides).toBeGreaterThan(400);
	expect(missing / sides).toBeLessThan(0.06);
});

test('carriageways leave the houses standing', () => {
	const walls = new Walls(outlines().list.filter((o) => o.bottom < 2.2));
	let [road, through] = [0, 0];
	for (const { kind, tris } of pieces) {
		if (!DRIVEN.includes(kind)) continue;
		for (const [ax, az, bx, bz, cx, cz] of tris) {
			const area = Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) / 2;
			road += area;
			if (walls.roof((ax + bx + cx) / 3, (az + bz + cz) / 3) !== null) through += area;
		}
	}
	expect(road).toBeGreaterThan(250_000);
	expect(through / road).toBeLessThan(0.01);
});

test('the ring has its lanes and the old town its narrow streets', () => {
	const mean = (list: Street[]) => list.reduce((n, s) => n + s.width, 0) / list.length;
	const ring = all.filter(
		(s) =>
			s.oneway &&
			s.kind === 'secondary' &&
			['Sonnenstraße', 'Karl-Scharnagl-Ring', 'Thomas-Wimmer-Ring'].includes(s.name)
	);
	expect(ring.length).toBeGreaterThan(20);
	// Three lanes of at least 3 m, one way.
	expect(mean(ring)).toBeGreaterThan(9);
	const old = all.filter(
		(s) => s.kind === 'residential' && s.line.every(([x, z]) => Math.hypot(x, z) < 420)
	);
	expect(old.length).toBeGreaterThan(40);
	expect(mean(old)).toBeLessThan(7.5);
	expect(new Set(old.map((s) => s.width)).size).toBeGreaterThan(12);
});

test('crossings lie on streets, and zebras are painted', () => {
	let [off, bare, zebras] = [0, 0, 0];
	for (let i = 0; i < a.crossings!.length; i += 5) {
		const [x, z] = [a.crossings![i]! / 100, a.crossings![i + 1]! / 100];
		if (!inBox(x, z, CORE)) continue;
		if (!DRIVEN.includes(underfoot(x, z)!)) off++;
		if (a.crossings![i + 4] !== 1) continue;
		zebras++;
		let white = 0;
		for (let dx = -3; dx <= 3; dx += 0.25)
			for (let dz = -3; dz <= 3; dz += 0.25) if (underfoot(x + dx, z + dz) === 'paint') white++;
		if (white < 60) bare++;
	}
	expect(off / (a.crossings!.length / 5)).toBeLessThan(0.02);
	expect(zebras).toBeGreaterThan(10);
	expect(bare).toBeLessThanOrEqual(zebras * 0.15);
});

test('setts are 9 cm and slabs 40 cm to 1 m, as laid in Munich', () => {
	const high = pictures().subarray(LAYERS.indexOf('setts') * SIDE * SIDE * 4);
	const { tile } = KINDS[kindOf('setts')]!;
	// Up the crown of an arc the picture repeats with every row of stones: the shift at which it
	// matches itself best is the size of one.
	const crown = Math.round((0.75 / tile) * SIDE);
	const level = (x: number, y: number) => high[((y % SIDE) * SIDE + crown + x) * 4 + 3]!;
	const match = (shift: number) => {
		let sum = 0;
		for (let x = -40; x < 40; x += 4)
			for (let y = 0; y < SIDE; y++) sum += Math.abs(level(x, y) - level(x, y + shift));
		return sum;
	};
	const shifts = Array.from({ length: 40 }, (_, i) => i + 15);
	const pitch = (shifts.reduce((best, s) => (match(s) < match(best) ? s : best)) * tile) / SIDE;
	expect(pitch).toBeGreaterThan(0.085);
	expect(pitch).toBeLessThan(0.11);
	for (const side of [...SLAB.courses, SLAB.long, ...SLAB.pavement]) {
		expect(side).toBeGreaterThanOrEqual(0.4);
		expect(side).toBeLessThanOrEqual(1);
	}
	// In photographs of the shopping streets a slab is about as long as one and a half feet are.
	expect(SLAB.long).toBeLessThanOrEqual(0.65);
	const turn = SLAB.courses.reduce((sum, c) => sum + c, 0);
	expect(turn * SLAB.band).toBeWithin(4, 6);
	expect(SLAB.channel).toBeWithin(3, 4);
});

test('the ground keeps to its share of the frame', () => {
	const group = meshes(baked.arrays, ground(), new MeshBasicMaterial());
	const size = (o: Object3D) => ((o as Mesh).geometry.index?.count ?? 0) / 3;
	const blocks = group.children.filter((o): o is LOD => o instanceof LOD);
	const far = group.children.filter((o) => o instanceof Mesh);
	expect(blocks.length).toBe(36);
	expect(blocks.length + far.length + 1).toBeLessThanOrEqual(90);
	// Even if one could look all ways at once, from the block where that costs most.
	const worst = Math.max(
		...blocks.map((eye) =>
			blocks.reduce((sum, b) => {
				const near = b.position.distanceTo(eye.position) < b.levels[1]!.distance;
				return sum + size(b.levels[near ? 0 : 1]!.object);
			}, 0)
		)
	);
	// The blades of grass near the eye are part of the ground, and drawn with everything else.
	let blades = 0;
	new Lawn(new DataTexture(), ground()).traverse((o) => {
		const g = (o as Mesh).geometry as InstancedBufferGeometry | undefined;
		if (g) blades += (g.getAttribute('position').count / 3) * g.instanceCount;
	});
	expect(blades).toBeGreaterThan(50_000);
	expect(worst + blades + far.reduce((sum, m) => sum + size(m), 0)).toBeLessThan(600_000);
	const bytes = SIDE * SIDE * 4 * LAYERS.length * (4 / 3) + FIELD.size * FIELD.size * 4;
	expect(bytes / 2 ** 20).toBeLessThan(60);
});

test('gravel in the sun is not much brighter than the lawn beside it, as in photographs', () => {
	// July photograph at the Kleinhesseloher See: lit gravel 0.48, lit lawn 0.34 of full light.
	const light = (name: Parameters<typeof kindOf>[0]) => {
		const { r, g, b } = new Color(KINDS[kindOf(name)]!.colour);
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	expect(light('gravel') / light('grass')).toBeLessThan(1.8);
	expect(light('gravel') / light('grass')).toBeGreaterThan(1.1);
});
