// Picks the squares of a ring that the camera can see and that have any green, and writes them
// where the graphics card reads them. It runs every frame and allocates nothing.
import { Box3, Frustum, Matrix4, type PerspectiveCamera, Vector3 } from 'three';
import { FARTHER, OVERLAP, type Ring } from './rings';

/** corner x and z from the base, side, dice; the ring's from and to, two to spare. */
export const WORDS = 8;

export type Ground = {
	/** Metres to the border of the green, positive on it. */
	edge(x: number, z: number): number;
	floor(x: number, z: number): number;
};

/** Squares that are drawn together, `n` of them this frame. */
export type Lot = { squares: Float32Array; n: number };

export class Squares {
	private readonly frustum = new Frustum();
	private readonly view = new Matrix4();
	private readonly box = new Box3();
	private readonly eye = new Vector3();
	private baseX = 0;
	private baseZ = 0;

	look(camera: PerspectiveCamera, baseX: number, baseZ: number): void {
		this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		this.frustum.setFromProjectionMatrix(this.view);
		this.eye.copy(camera.position);
		this.baseX = baseX;
		this.baseZ = baseZ;
	}

	/** Writes the ring's squares, the near ones to the first lot and the far ones to the second. */
	fill(ring: Ring, tall: number, ground: Ground, [close, far]: readonly [Lot, Lot]): void {
		const { eye } = this;
		const { side } = ring;
		const half = side / 2;
		const from = ring.from / OVERLAP;
		const [i0, i1] = [Math.floor((eye.x - ring.to) / side), Math.floor((eye.x + ring.to) / side)];
		const [j0, j1] = [Math.floor((eye.z - ring.to) / side), Math.floor((eye.z + ring.to) / side)];
		close.n = far.n = 0;
		for (let j = j0; j <= j1; j++)
			for (let i = i0; i <= i1; i++) {
				const x = (i + 0.5) * side;
				const z = (j + 0.5) * side;
				const ax = Math.abs(x - eye.x);
				const az = Math.abs(z - eye.z);
				const near = Math.hypot(Math.max(ax - half, 0), Math.max(az - half, 0));
				if (near > ring.to) continue;
				const y = ground.floor(x, z);
				// On a slope the ground comes up to half a metre nearer than its middle tells.
				const off = Math.hypot(near, Math.max(Math.abs(eye.y - y) - half * 0.4, 0));
				if (off > ring.to || Math.hypot(ax + half, az + half, eye.y - y + half * 0.4) < from)
					continue;
				if (!this.seen(x, y, z, half, tall) || !green(ground, x, z, side)) continue;
				const lot = off < ring.from * FARTHER ? close : far;
				const at = lot.n * WORDS;
				if (at >= lot.squares.length) continue;
				lot.squares[at] = x - half - this.baseX;
				lot.squares[at + 1] = z - half - this.baseZ;
				lot.squares[at + 2] = side;
				lot.squares[at + 3] = dice(i, j);
				lot.squares[at + 4] = ring.from;
				lot.squares[at + 5] = ring.to;
				lot.n++;
			}
	}

	private seen(x: number, y: number, z: number, half: number, tall: number): boolean {
		const { box } = this;
		const lean = half * 0.4;
		box.min.set(x - half - tall, y - lean, z - half - tall);
		box.max.set(x + half + tall, y + lean + tall * 1.6, z + half + tall);
		return this.frustum.intersectsBox(box);
	}
}

function green(ground: Ground, x: number, z: number, side: number): boolean {
	// The border is told up to two metres, so points three metres apart miss nothing that matters.
	const steps = Math.max(Math.ceil(side / 3), 1);
	const reach = (side / steps) * 0.71;
	for (let b = 0; b < steps; b++)
		for (let a = 0; a < steps; a++) {
			const [u, v] = [(a + 0.5) / steps - 0.5, (b + 0.5) / steps - 0.5];
			if (ground.edge(x + u * side, z + v * side) > -Math.min(reach, 1.9)) return true;
		}
	return false;
}

function dice(i: number, j: number): number {
	let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 8) / 16777216;
}
