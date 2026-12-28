// The water's shape: square tiles, laid only where the map has water, close by in fine meshes and
// far away in coarse ones. Each fineness is one draw call. Which tiles are in sight is worked out
// here every frame, without making anything new.
import {
	BufferAttribute,
	DynamicDrawUsage,
	Frustum,
	Group,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	type Material,
	Matrix4,
	Mesh,
	type PerspectiveCamera,
	Sphere,
	Vector3
} from 'three';
import { CELLS, TILE } from './file';
import type { Sheet } from './sheet';
import { WAVE } from './wave';

/** Metres between two points of a mesh, up to which distance it is used, and most tiles of it. */
const FINE = [
	{ step: 0.25, near: 90, most: 6 },
	{ step: 1, near: 95, most: 80 },
	{ step: 4, near: 420, most: 420 },
	{ step: 16, near: Infinity, most: 1776 }
] as const;
/** The rim of a tile hangs down a little, so that no gap opens to a coarser neighbour. */
const HEM = 0.3;

function grid(step: number, most: number): InstancedBufferGeometry {
	const n = TILE / step;
	const points: number[] = [];
	const faces: number[] = [];
	for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) points.push(c * step, 0, r * step);
	const at = (c: number, r: number) => r * (n + 1) + c;
	for (let r = 0; r < n; r++)
		for (let c = 0; c < n; c++) {
			const [a, b, d, e] = [at(c, r), at(c + 1, r), at(c, r + 1), at(c + 1, r + 1)];
			// Alternating diagonals keep waves from leaning all one way.
			if ((r + c) & 1) faces.push(a, d, b, b, d, e);
			else faces.push(a, d, e, a, e, b);
		}
	const rim: [number, number][] = [];
	for (let i = 0; i < n; i++) rim.push([i, 0]);
	for (let i = 0; i < n; i++) rim.push([n, i]);
	for (let i = n; i > 0; i--) rim.push([i, n]);
	for (let i = n; i > 0; i--) rim.push([0, i]);
	const first = points.length / 3;
	for (const [c, r] of rim) points.push(c * step, HEM, r * step);
	rim.forEach(([c, r], i) => {
		const j = (i + 1) % rim.length;
		const [a, b] = [at(c, r), at(rim[j]![0], rim[j]![1])];
		faces.push(a, b, first + i, b, first + j, first + i);
	});
	const g = new InstancedBufferGeometry();
	g.setAttribute('position', new BufferAttribute(Float32Array.from(points), 3));
	g.setIndex(faces);
	g.setAttribute('aStep', new BufferAttribute(new Float32Array(points.length / 3).fill(step), 1));
	const tiles = new InstancedBufferAttribute(new Float32Array(most * 4), 4);
	tiles.setUsage(DynamicDrawUsage);
	g.setAttribute('aTile', tiles);
	g.instanceCount = 0;
	return g;
}

export function gnawedOf({ bases, fields: { bank, bed, swing } }: Sheet): Uint8Array {
	return Uint8Array.from(bases, (_, i) => {
		for (let k = i * CELLS; k < (i + 1) * CELLS; k++)
			if (bank[k]! > 0.08 && bank[k]! < 1 && swing[k]! > 0.05 && Math.abs(bed[k]!) < 0.5) return 1;
		return 0;
	});
}

export class Patches {
	readonly object = new Group();
	private readonly meshes: Mesh<InstancedBufferGeometry>[];
	private readonly corners: Float32Array;
	private readonly frustum = new Frustum();
	private readonly view = new Matrix4();
	private readonly ball = new Sphere(new Vector3(), 25);
	/** Tiles where a stream has gnawed at a steep bank: the finest mesh shows it close by. */
	private readonly gnawed: Uint8Array;
	/** Tiles in sight during the last frame. */
	seen = 0;

	/** `bases`: the water's height in each tile, NaN where none lies. */
	constructor(
		sheet: Pick<Sheet, 'corner'>,
		private readonly bases: Float32Array,
		material: Material,
		gnawed = gnawedOf(sheet as Sheet)
	) {
		this.meshes = FINE.map(({ step, most }) => {
			const mesh = new Mesh(grid(step, Math.min(most, bases.length)), material);
			mesh.name = `water, ${step} m`;
			mesh.frustumCulled = false;
			mesh.receiveShadow = true;
			// After everything solid: a boat can keep the water out of its hull (see index.ts).
			mesh.renderOrder = 5;
			return mesh;
		});
		this.object.add(...this.meshes);
		this.corners = new Float32Array(bases.length * 2);
		bases.forEach((_, i) => this.corners.set(sheet.corner(i), i * 2));
		this.gnawed = gnawed;
	}

	/** Another tile lies in a slot from now on. */
	place(slot: number, [x, z]: readonly [number, number]): void {
		this.corners.set([x, z], slot * 2);
	}

	update(camera: PerspectiveCamera): void {
		const { frustum, view, ball, meshes, bases, corners } = this;
		camera.updateMatrixWorld();
		frustum.setFromProjectionMatrix(
			view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
		);
		const eye = camera.position;
		// A long lens brings things near, and with them their detail.
		const lens = Math.tan((camera.fov * Math.PI) / 360) / 0.577;
		for (const mesh of meshes) mesh.geometry.instanceCount = 0;
		this.seen = 0;
		for (let i = 0; i < bases.length; i++) {
			if (Number.isNaN(bases[i])) continue;
			const x = corners[i * 2]!;
			const z = corners[i * 2 + 1]!;
			ball.center.set(x + TILE / 2, bases[i]!, z + TILE / 2);
			if (!frustum.intersectsSphere(ball)) continue;
			this.seen++;
			const far = Math.max(eye.distanceTo(ball.center) - 23, 0) * lens;
			const atWave =
				Math.abs(ball.center.x - WAVE.at[0]) < 20 && Math.abs(ball.center.z + 685) < 24;
			const close = atWave || (this.gnawed[i] === 1 && far === 0);
			for (let k = close ? 0 : 1; k < FINE.length; k++) {
				const g = meshes[k]!.geometry;
				if (far > FINE[k]!.near || g.instanceCount >= FINE[k]!.most) continue;
				const tiles = g.getAttribute('aTile') as InstancedBufferAttribute;
				tiles.setXYZW(g.instanceCount++, x, z, i, bases[i]!);
				break;
			}
		}
		for (const { geometry } of meshes) {
			const tiles = geometry.getAttribute('aTile') as InstancedBufferAttribute;
			tiles.needsUpdate = geometry.instanceCount > 0;
		}
	}

	dispose(): void {
		for (const { geometry } of this.meshes) geometry.dispose();
	}
}
