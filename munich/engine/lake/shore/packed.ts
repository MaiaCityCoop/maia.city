// The lake's ground in a third of the bytes, and the same ground: squares side by side share the
// points between them, no piece has as many points as two bytes can count, and in whole millimetres
// from its middle every point fits into two bytes each way.
import { BufferAttribute, BufferGeometry, Mesh, type Material } from 'three';
import { LEVEL } from '../place';
import type { Piece } from './mesh';

const STEP = 0.001;
/** Four numbers a point, of which one is spare: a card wants to read four bytes at a time. */
const EACH = 4;
/** Points stand half a metre apart at the nearest, and a piece is no more than 64 metres wide. */
const [FINE, WIDE] = [2, 129];
const last = new Int32Array(WIDE * WIDE);

const alike = (a: Int8Array, i: number, b: Int8Array, j: number): boolean =>
	a[i * EACH] === b[j * EACH] &&
	a[i * EACH + 1] === b[j * EACH + 1] &&
	a[i * EACH + 2] === b[j * EACH + 2];

/** One piece of ground, put where it belongs. */
export function groundMesh({ position, normal, index }: Piece, material: Material): Mesh {
	const [low, high] = [
		[Infinity, Infinity],
		[-Infinity, -Infinity]
	];
	for (let i = 0; i < position.length; i += 3)
		for (const k of [0, 1] as const) {
			const v = position[i + k * 2]!;
			if (v < low[k]!) low[k] = v;
			if (v > high[k]!) high[k] = v;
		}
	// Whole metres, and the same height for all: where two pieces meet, both say the same number.
	const [x, z] = [0, 1].map((k) => Math.round((low[k]! + high[k]!) / 2)) as [number, number];
	const middle = [x, LEVEL, z] as const;
	const all = position.length / 3;
	const [short, up] = [new Int16Array(all * EACH), new Int8Array(all * EACH)];
	const as = new Uint32Array(all);
	let n = 0;
	last.fill(-1);
	for (let i = 0; i < all; i++) {
		const [px, py, pz] = [position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!];
		const at = (pz - low[1]!) * FINE * WIDE + (px - low[0]!) * FINE;
		const y = Math.round((py - middle[1]) / STEP);
		const o = last[at]!;
		if (o >= 0 && short[o * EACH + 1] === y && alike(up, o, normal, i)) {
			as[i] = o;
			continue;
		}
		as[i] = last[at] = n;
		short[n * EACH] = Math.round((px - x) / STEP);
		short[n * EACH + 1] = y;
		short[n * EACH + 2] = Math.round((pz - z) / STEP);
		for (let k = 0; k < 3; k++) up[n * EACH + k] = normal[i * EACH + k]!;
		n++;
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(short.slice(0, n * EACH), EACH));
	geometry.setAttribute('normal', new BufferAttribute(up.slice(0, n * EACH), EACH, true));
	const corners = n <= 0xffff ? new Uint16Array(index.length) : new Uint32Array(index.length);
	for (let i = 0; i < index.length; i++) corners[i] = as[index[i]!]!;
	geometry.setIndex(new BufferAttribute(corners, 1));
	geometry.computeBoundingSphere();
	const mesh = new Mesh(geometry, material);
	mesh.position.set(...middle);
	mesh.scale.setScalar(STEP);
	mesh.updateMatrix();
	mesh.matrixAutoUpdate = false;
	mesh.receiveShadow = true;
	return mesh;
}
