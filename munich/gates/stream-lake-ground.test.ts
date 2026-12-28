// The lake's ground lies on the card in a third of the bytes and is the same ground: every point within half
// a millimetre, and where two pieces meet there is no crack between them.
import { expect, test } from 'bun:test';
import { type InstancedBufferGeometry, type Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { bicycles } from '../engine/lake/seehaus/bikes';
import { greenery } from '../engine/lake/seehaus/green';
import { leavesOf } from '../engine/lake/seehaus/leaves';
import { groundMesh } from '../engine/lake/shore/packed';
import { BOX, LEVEL } from '../engine/lake/place';
import { bare, type GreenAt } from '../engine/meadow/contract';
import { Field } from '../engine/meadow/field';
import { Window } from '../engine/meadow/window';
import type { Floor } from '../engine/people/floor';
import { Library } from '../engine/people/library';
import { chance } from '../engine/people/random';
import { Things } from '../engine/people/things';
import { made } from '../engine/render/queue';

const ACROSS = 24;
/** A piece of rough ground from `x` on, three hundred metres to a side as the lake's are. */
function piece(x: number, z: number) {
	const position: number[] = [];
	const index: number[] = [];
	for (let j = 0; j <= ACROSS; j++)
		for (let i = 0; i <= ACROSS; i++) {
			const at = [x + (i * 52) / ACROSS, z + (j * 52) / ACROSS] as const;
			const seed = Math.round(at[0] * 977 + at[1] * 131);
			position.push(at[0], LEVEL - 2 + chance(seed, 3) * 9, at[1]);
			const n = j * (ACROSS + 1) + i;
			if (i < ACROSS && j < ACROSS) index.push(n, n + 1, n + ACROSS + 1);
		}
	return {
		position: Float32Array.from(position),
		normal: new Int8Array((position.length / 3) * 4).fill(64),
		index: Uint32Array.from(index)
	};
}
const at = (mesh: Mesh, i: number) =>
	new Vector3()
		.fromBufferAttribute(mesh.geometry.attributes.position!, i)
		.applyMatrix4(mesh.matrix);

test('every point is where it was, in half the bytes', () => {
	const [x, z] = [BOX.minX + 0.37, BOX.minZ + 11.83];
	const whole = piece(x, z);
	const mesh = groundMesh(whole as never, new MeshBasicMaterial());
	let off = 0;
	for (let i = 0; i < whole.position.length / 3; i++)
		off = Math.max(off, at(mesh, i).distanceTo(new Vector3().fromArray(whole.position, i * 3)));
	// Half a millimetre each way, and what 32-bit numbers lose at 2.5 kilometres.
	expect(off).toBeLessThan(0.0012);
	const { position, normal } = mesh.geometry.attributes;
	expect(position!.array.byteLength).toBe((whole.position.byteLength / 3) * 2);
	expect(normal!.normalized).toBe(true);
	expect(mesh.geometry.index!.array.byteLength).toBe(whole.index.byteLength / 2);
	expect(Array.from(mesh.geometry.index!.array)).toEqual(Array.from(whole.index));
});

test('two pieces that meet say the same numbers where they meet', () => {
	const [left, right] = [piece(1500, -2500), piece(1552, -2500)].map((it) =>
		groundMesh(it as never, new MeshBasicMaterial())
	);
	for (let j = 0; j <= ACROSS; j++) {
		const [a, b] = [at(left!, j * (ACROSS + 1) + ACROSS), at(right!, j * (ACROSS + 1))];
		expect(a.distanceTo(b)).toBeLessThan(1e-6);
	}
});

test('squares side by side share their points, and the ground stays what it was', () => {
	const flat = { position: [] as number[], normal: [] as number[], index: [] as number[] };
	// Two squares of two metres, each with its own four corners, the second with a crease.
	for (const [n, x] of [1500, 1502].entries()) {
		for (const [i, j] of [
			[0, 0],
			[2, 0],
			[0, 2],
			[2, 2]
		] as const) {
			flat.position.push(x + i, LEVEL + i / 7, -2500 + j);
			flat.normal.push(0, n && j ? 90 : 127, 0, 0);
		}
		flat.index.push(...[0, 2, 1, 1, 2, 3].map((k) => k + n * 4));
	}
	flat.position[13] = flat.position[4]!;
	flat.position[19] = flat.position[10]!;
	const whole = {
		position: Float32Array.from(flat.position),
		normal: Int8Array.from(flat.normal),
		index: Uint32Array.from(flat.index)
	};
	const mesh = groundMesh(whole, new MeshBasicMaterial());
	// One of the two points on the border is the same point; the crease keeps the other one twice.
	expect(mesh.geometry.attributes.position!.count).toBe(7);
	const { index } = mesh.geometry;
	flat.index.forEach((k, i) => {
		const was = new Vector3().fromArray(whole.position, k * 3);
		expect(at(mesh, index!.getX(i)).distanceTo(was)).toBeLessThan(0.0012);
		expect(mesh.geometry.attributes.normal!.array[index!.getX(i) * 4 + 1]).toBe(
			whole.normal[k * 4 + 1]!
		);
	});
});

test('the leaves of the hedges are where they were, in a sixth of the bytes', () => {
	const { leaves } = greenery();
	const { geometry, matrix } = leavesOf(leaves, new MeshBasicMaterial());
	const { leafA, leafB, leafC, color, normal } = geometry.attributes;
	const lists = [leafA!, leafB!, leafC!];
	expect((geometry as InstancedBufferGeometry).instanceCount).toBe(leaves.corners / 4);
	let off = 0;
	const [is, was] = [new Vector3(), new Vector3()];
	for (let i = 0; i < leaves.corners; i++) {
		const n = Math.floor(i / 4);
		const [x, y, z] = [0, 1, 2].map((k) => {
			const at = (i % 4) * 3 + k;
			return lists[at >> 2]!.array[n * 4 + (at & 3)]!;
		}) as [number, number, number];
		is.set(x, y, z).applyMatrix4(matrix);
		off = Math.max(off, is.distanceTo(was.fromArray(leaves.p, i * 3)));
		off = Math.max(off, Math.abs(color!.getX(n) - leaves.c[i * 3]!));
		off = Math.max(off, Math.abs(normal!.getY(n) - leaves.n[i * 3 + 1]!) / 10);
	}
	expect(off).toBeLessThan(0.0012);
	const { boundingSphere } = geometry;
	expect(boundingSphere!.radius * 0.001).toBeGreaterThan(25);
	const bytes = Object.values(geometry.attributes).reduce((sum, a) => sum + a.array.byteLength, 0);
	expect(bytes).toBeLessThan((leaves.corners * 44 + leaves.index.length * 4) / 5.5);
});

test('a meadow asked about in pieces is the one asked about at once', () => {
	const hills: GreenAt = (x, z, out) =>
		Object.assign(out, { edge: Math.sin(x / 9), wear: Math.cos(z / 7) ** 2, meadow: 0.5 });
	const [pieces, once] = [0, 1].map(
		() => new Window(hills, (x, z) => x - z, { side: 64, step: 0.5 })
	) as [Window, Window];
	const steps = [...pieces.around(17.3, -42.8)].length;
	once.move(17.3, -42.8, Infinity);
	expect(steps).toBe(16);
	expect(pieces.version).toBe(once.version);
	for (const name of ['look', 'kind', 'floor'] as const)
		expect(Array.from(pieces[name])).toEqual(Array.from(once[name]));
	// Whoever walks on asks for a few rows more, not for all of it anew.
	let asked = 0;
	const ask: GreenAt = (x, z, out) => {
		asked++;
		return hills(x, z, out);
	};
	const counted = new Window(ask, null, {
		side: 64,
		step: 0.5
	});
	for (const _ of counted.around(0, 0));
	asked = 0;
	counted.move(1, 0, 512);
	expect(asked).toBe(2 * 64);
});

test('a place with ground of its own has its grass in the windows of the city, and leaves none', () => {
	const lawn =
		(edge: number): GreenAt =>
		(_x, _z, out) =>
			Object.assign(bare(out), { edge });
	const [field, eye] = [new Field(lawn(1), () => 1), new Vector3(-40, 0, 0)];
	const says = (x: number) => [field.edge(x, 3).toFixed(1), field.floor(x, 3)];
	field.update(eye);
	const place = {
		...{ box: { minX: 0, maxX: 600, minZ: -300, maxZ: 300 }, green: lawn(-1), height: () => 5 },
		holds: (x: number) => x > 0
	};
	// It is asked where somebody stood a moment ago.
	const tell = made(field.hosts(place, -46, 2));
	expect([says(-20), says(12)]).toEqual([
		['1.0', 1],
		['1.0', 1]
	]);
	tell(true);
	field.update(eye, 1 / 60);
	expect([says(-20), says(12)]).toEqual([
		['1.0', 1],
		['-1.0', 5]
	]);
	tell(false);
	for (let k = 0; k < 400; k++) field.update(eye, 1 / 60);
	expect(says(12)).toEqual(['1.0', 1]);
	field.dispose();
});

test('whoever brings only bicycles moulds nothing else', () => {
	const [library, floor] = [new Library(), { lift: () => 0 } as unknown as Floor];
	const things = new Things(bicycles(), library, floor, () => 0, {});
	expect(things.list.length).toBeGreaterThan(5);
	expect(library.pieces.length).toBeLessThanOrEqual(3);
	things.dispose();
});
