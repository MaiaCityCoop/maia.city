// All models in one table that the graphics card reads corner by corner. An instance names a thing
// and a chunk of the table, so hundreds of different models are drawn in one call: a person is a
// handful of chunks (trousers, jacket, head, hair, bag) that share the same moving bones.
import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import type { Shape } from './models/shape';

/** Triangles of a chunk. Small, because the rest of a model's last chunk is drawn for nothing. */
export const CHUNK = 32;
export const CORNERS = CHUNK * 3;
const TEXELS = 2;
export const LIBRARY_WIDTH = CORNERS * TEXELS * 4;

export type Piece = { first: number; chunks: number; triangles: number };

/** A direction as one number, exact enough for shading: 11 bits each way round and up. */
export function packNormal([x, y, z]: readonly [number, number, number]): number {
	const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
	let [u, v] = [x / sum, z / sum];
	if (y < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
	return Math.round((u * 0.5 + 0.5) * 2047) + Math.round((v * 0.5 + 0.5) * 2047) * 2048;
}

export class Library {
	private data: number[] = [];
	private count = 0;
	readonly pieces: Piece[] = [];

	/** Adds a model and says which piece it is. */
	add(shape: Shape): number {
		const { corners } = shape;
		const chunks = Math.ceil(corners.length / CORNERS);
		this.pieces.push({ first: this.count, chunks, triangles: corners.length / 3 });
		for (let i = 0; i < chunks * CORNERS; i++) {
			// Spare corners sit on the last one, where a triangle has no area.
			const c = corners[Math.min(i, corners.length - 1)]!;
			const [a, b, share] = c.hold;
			this.data.push(c.p[0], c.p[1], c.p[2], packNormal(c.n), c.paint, a + b * 32, share, c.shade);
		}
		this.count += chunks;
		return this.pieces.length - 1;
	}

	texture(): DataTexture {
		const texels = this.data.length / 4;
		const rows = Math.max(Math.ceil(texels / LIBRARY_WIDTH), 1);
		const data = new Float32Array(rows * LIBRARY_WIDTH * 4);
		data.set(this.data);
		return table(data, LIBRARY_WIDTH, rows);
	}
}

/** A texture used as a plain table of numbers. */
export function table(data: Float32Array, width: number, height: number): DataTexture {
	const t = new DataTexture(
		data as Float32Array<ArrayBuffer>,
		width,
		height,
		RGBAFormat,
		FloatType
	);
	t.minFilter = t.magFilter = NearestFilter;
	t.generateMipmaps = false;
	t.needsUpdate = true;
	return t;
}

/** Reads one corner of the library. `corner` counts within the whole table. */
export const READ_LIBRARY = /* glsl */ `
uniform highp sampler2D uLibrary;
void readCorner(int corner, out vec4 a, out vec4 b) {
	int texel = corner * ${TEXELS};
	ivec2 at = ivec2(texel % ${LIBRARY_WIDTH}, texel / ${LIBRARY_WIDTH});
	a = texelFetch(uLibrary, at, 0);
	b = texelFetch(uLibrary, at + ivec2(1, 0), 0);
}
vec3 unpackNormal(float packedNormal) {
	int n = int(packedNormal);
	vec2 f = vec2(float(n % 2048), float(n / 2048)) / 2047.0 * 2.0 - 1.0;
	vec3 v = vec3(f.x, 1.0 - abs(f.x) - abs(f.y), f.y);
	if (v.y < 0.0) v.xz = (1.0 - abs(v.zx)) * vec2(v.x < 0.0 ? -1.0 : 1.0, v.z < 0.0 ? -1.0 : 1.0);
	return normalize(v);
}
`;
