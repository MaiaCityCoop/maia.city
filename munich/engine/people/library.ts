// All models in one table that the graphics card reads corner by corner. An instance names a thing
// and a chunk of the table, so hundreds of different models are drawn in one call: a person is a
// handful of chunks (trousers, jacket, head, hair, bag) that share the same moving bones.
import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import type { Shape } from './models/shape';
import { once } from '../render/once';
import { Shelf } from '../render/shelf';

/** Triangles of a chunk. Small, because the rest of a model's last chunk is drawn for nothing. */
export const CHUNK = 32;
export const CORNERS = CHUNK * 3;
const TEXELS = 2;
export const LIBRARY_WIDTH = CORNERS * TEXELS * 4;

export type Piece = { first: number; chunks: number; triangles: number };

/** A direction as one number, exact enough for shading: 11 bits each way round and up. */
export function packNormal(n: readonly [number, number, number]): number {
	const sum = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) || 1;
	let u = n[0] / sum;
	let v = n[2] / sum;
	if (n[1] < 0) {
		const was = u;
		u = (1 - Math.abs(v)) * (u < 0 ? -1 : 1);
		v = (1 - Math.abs(was)) * (v < 0 ? -1 : 1);
	}
	return Math.round((u * 0.5 + 0.5) * 2047) + Math.round((v * 0.5 + 0.5) * 2047) * 2048;
}

/** A model as the table holds it: whole chunks, eight numbers a corner. */
export type Packed = { triangles: number; data: Float32Array };

export function pack({ corners }: Shape): Packed {
	const room = Math.ceil(corners.length / CORNERS) * CORNERS;
	const data = new Float32Array(room * TEXELS * 4);
	for (let i = 0; i < room; i++) {
		// Spare corners sit on the last one, where a triangle has no area.
		const { p, n, hold, paint, mark, shade, told } = corners[Math.min(i, corners.length - 1)]!;
		const o = i * TEXELS * 4;
		data[o] = p[0];
		data[o + 1] = p[1];
		data[o + 2] = p[2];
		data[o + 3] = packNormal(n);
		data[o + 4] = paint + (mark ?? 0);
		// Fourteen bits above the bones are free for what measured skin knows of its place.
		const place = told ? Math.round(told[0] * 127) + Math.round(told[1] * 127) * 128 : 0;
		data[o + 5] = hold[0] + hold[1] * 32 + place * 1024;
		data[o + 6] = hold[2];
		data[o + 7] = shade;
	}
	return { triangles: corners.length / 3, data };
}

export class Library {
	private readonly models: Float32Array[] = [];
	private count = 0;
	readonly pieces: Piece[] = [];

	/** With a shelf its models lie in one table with those of everybody else who puts theirs there. */
	constructor(private readonly shelf?: Shelf) {}

	/** Adds a model and says which piece it is. */
	add(model: Shape | Packed): number {
		const { triangles, data } = 'data' in model ? model : pack(model);
		const chunks = data.length / (CORNERS * TEXELS * 4);
		const first = this.shelf ? this.shelf.put(data) / (CORNERS * TEXELS * 4) : this.count;
		this.pieces.push({ first, chunks, triangles });
		if (!this.shelf) this.models.push(data);
		this.count += chunks;
		return this.pieces.length - 1;
	}

	texture(): DataTexture {
		if (this.shelf) return this.shelf.texture();
		const rows = Math.max(Math.ceil((this.count * CORNERS * TEXELS) / LIBRARY_WIDTH), 1);
		const data = new Float32Array(rows * LIBRARY_WIDTH * 4);
		let at = 0;
		for (const model of this.models) {
			data.set(model, at);
			at += model.length;
		}
		return once(table(data, LIBRARY_WIDTH, rows));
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

/** Where the chests of the city, the river and the fair keep their models together. */
export const SHELF = new Shelf(LIBRARY_WIDTH, table);

/** Reads one corner of the library. `corner` counts within the whole table. */
export const READ_LIBRARY = /* glsl */ `
uniform highp sampler2D uLibrary;
/** What a corner of measured skin knows of its place, each 0 to 1 (models/shape.ts, told). */
vec2 cornerTold = vec2(0.0);
void readCorner(int corner, out vec4 a, out vec4 b) {
	int texel = corner * ${TEXELS};
	ivec2 at = ivec2(texel % ${LIBRARY_WIDTH}, texel / ${LIBRARY_WIDTH});
	a = texelFetch(uLibrary, at, 0);
	b = texelFetch(uLibrary, at + ivec2(1, 0), 0);
	int told = int(b.y) / 1024;
	b.y -= float(told * 1024);
	cornerTold = vec2(float(told % 128), float(told / 128)) / 127.0;
}
/** Of a ribbon of hair what its mark says; of skin what it was told. */
vec4 lockOf(float paint, int code) {
	if (paint < 1.0 || paint > 12.9) return vec4(cornerTold, 0.0, 0.0);
	// Cloth is no lock of hair. Who knows of a head over it writes that here (near.ts).
	if (paint >= 2.0) return vec4(0.0);
	if (code % 2 == 1) {
		// A strip of measured hair: across it, along it, and which way it runs (measured/hair-grow.ts).
		int both = int(cornerTold.x * 127.0 + 0.5);
		float turn = float(both % 64) * 0.09817477;
		return vec4(float(both / 64), cornerTold.y, cos(turn), sin(turn));
	}
	return vec4(float((code / 2) % 2), float((code / 4) % 16) / 15.0, float((code / 64) % 64), float(code % 2));
}
vec3 unpackNormal(float packedNormal) {
	int n = int(packedNormal);
	vec2 f = vec2(float(n % 2048), float(n / 2048)) / 2047.0 * 2.0 - 1.0;
	vec3 v = vec3(f.x, 1.0 - abs(f.x) - abs(f.y), f.y);
	if (v.y < 0.0) v.xz = (1.0 - abs(v.zx)) * vec2(v.x < 0.0 ? -1.0 : 1.0, v.z < 0.0 ? -1.0 : 1.0);
	return normalize(v);
}
`;
