// A shape of a few hundred flat pieces for something one sees from the other end of the town: every
// corner has its colour, so all such shapes are drawn with one material.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, MeshStandardMaterial } from 'three';

export type V3 = readonly [number, number, number];

export class Sheet {
	readonly at: number[] = [];
	readonly colour: number[] = [];
	private readonly now = new Color();

	quad(colour: number, a: V3, b: V3, c: V3, d: V3): void {
		this.now.set(colour);
		for (const p of [a, b, c, a, c, d]) {
			this.at.push(...p);
			this.colour.push(this.now.r, this.now.g, this.now.b);
		}
	}

	/** A bar between two points, seen from every side: two bands that cross. */
	bar(colour: number, [x, y, z]: V3, [u, v, w]: V3, wide: number): void {
		const [dx, dy, dz] = [u - x, v - y, w - z];
		const long = Math.hypot(dx, dy, dz) || 1;
		const flat = Math.hypot(dx, dz);
		// Across it on the level, and square to both; a mast has any way across.
		const [ax, az] = flat > 1e-3 ? [-dz / flat, dx / flat] : [1, 0];
		const [bx, by, bz] = [(dy * az) / long, (dz * ax - dx * az) / long, (-dy * ax) / long];
		for (const [i, j, k] of [
			[ax, 0, az],
			[bx, by, bz]
		] as const) {
			const [p, q, r] = [(i * wide) / 2, (j * wide) / 2, (k * wide) / 2];
			this.quad(
				colour,
				[x - p, y - q, z - r],
				[x + p, y + q, z + r],
				[u + p, v + q, w + r],
				[u - p, v - q, w - r]
			);
		}
	}

	geometry(): BufferGeometry {
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3));
		g.setAttribute('color', new BufferAttribute(new Float32Array(this.colour), 3));
		g.computeVertexNormals();
		return g;
	}
}

export const farSkin = (): MeshStandardMaterial =>
	new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: DoubleSide });
