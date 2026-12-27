// The gravel of the beer garden: one sheet a few centimetres over the city's ground, ragged where
// it meets the grass.
import { BufferAttribute, BufferGeometry, Mesh, type MeshStandardMaterial } from 'three';
import type { HeightAt } from '../../../city/height';
import type { Frame } from '../../part';
import { GRAVEL, onGravel } from '../site';
import { gravel, strew } from './gravel';

/** Metres the sheet lies over the ground the city's triangles make. */
export const LIFT = 0.07;
/** Towards its rim a layer comes down to the ground before its stones thin out, or the edge would
 * stand up like cardboard and throw a shadow. */
export const liftAt = (rim: number, high = LIFT): number =>
	-0.008 + (high + 0.008) * Math.min(Math.max((rim - 0.3) / 0.6, 0), 1);
const CELL = 1.5;

export function sheet(height: HeightAt): BufferGeometry {
	const [xs, zs] = [GRAVEL.map((p) => p[0]), GRAVEL.map((p) => p[1])];
	const [x0, z0] = [Math.min(...xs) - CELL, Math.min(...zs) - CELL];
	const [w, h] = [
		Math.ceil((Math.max(...xs) + CELL - x0) / CELL),
		Math.ceil((Math.max(...zs) + CELL - z0) / CELL)
	];
	const number = new Int32Array((w + 1) * (h + 1)).fill(-1);
	const deep = Float32Array.from(number, (_, i) =>
		onGravel(x0 + (i % (w + 1)) * CELL, z0 + Math.floor(i / (w + 1)) * CELL)
	);
	const [pos, rim, normal, index]: [number[], number[], number[], number[]] = [[], [], [], []];
	const corner = (i: number, j: number): number => {
		const at = j * (w + 1) + i;
		if (number[at]! >= 0) return number[at]!;
		const [x, z] = [x0 + i * CELL, z0 + j * CELL];
		const inner = Math.min(Math.max(deep[at]! / 1.6 + 0.25, 0), 1.2);
		pos.push(x, height(x, z) + liftAt(inner), z);
		normal.push(0, 1, 0);
		rim.push(inner);
		return (number[at] = pos.length / 3 - 1);
	};
	for (let j = 0; j < h; j++)
		for (let i = 0; i < w; i++) {
			const at = j * (w + 1) + i;
			if (Math.max(deep[at]!, deep[at + 1]!, deep[at + w + 1]!, deep[at + w + 2]!) < -0.4) continue;
			const [a, b, c, d] = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
			index.push(a, d, c, a, c, b);
		}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
	g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
	g.setAttribute('uv', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
	g.setAttribute('rim', new BufferAttribute(new Float32Array(rim), 1));
	g.setIndex(index);
	return g;
}

export class Floor {
	readonly object: Mesh;

	constructor(height: HeightAt) {
		const m = gravel();
		m.polygonOffset = true;
		m.polygonOffsetFactor = m.polygonOffsetUnits = -2;
		this.object = new Mesh(sheet(height), m);
		this.object.name = 'gravel of the beer garden';
		this.object.receiveShadow = true;
		this.object.matrixAutoUpdate = false;
	}

	update({ air }: Frame): void {
		strew(air.season);
	}

	dispose(): void {
		this.object.geometry.dispose();
		(this.object.material as MeshStandardMaterial).dispose();
	}
}
