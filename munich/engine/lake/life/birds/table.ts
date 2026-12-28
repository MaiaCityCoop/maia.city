// The birds' models as the graphics card reads them: one corner in four whole numbers. Kept as
// twelve floating numbers a corner they were twenty megabytes, a sixth of the lake's memory. Five
// triangles meet in a corner, so each is kept once, and behind them all, four to a dot, stands which
// corner comes when: that more than halves it again.
//
//   x  place x, place y (16 bits each)
//   y  place z (16), shade (6), colour's number (6), feather picture's layer and one (4)
//   z  normal (2 x 10), across the picture (12)
//   w  down the picture (12), two bones (5 each), the second one's share (7), stuff (3)
import { DataTexture, NearestFilter, RGBAIntegerFormat, UnsignedIntType } from 'three';
import { CORNERS } from '../../../people/library';
import { TEXELS } from './maker';

/** Metres a place can be from a bird's middle. */
const REACH = 1.6;
const WIDTH = CORNERS * 16;
/** Colours of bills, legs and eyes all kinds may have together. */
export const TINTS = 64;
const NUMBERS = TEXELS * 4;

const whole = (v: number, bits: number) =>
	Math.round(Math.min(Math.max(v, 0), 1) * (2 ** bits - 1));
const part = (v: number, bits: number) => v / (2 ** bits - 1);

/** Corner `i` of a model as four numbers. `tints` learns the colours as they come. */
export function packCorner(from: ArrayLike<number>, i: number, tints: number[]): number[] {
	const v = (k: number) => from[i * NUMBERS + k]!;
	const place = (k: number) => whole((v(k) / REACH) * 0.5 + 0.5, 16);
	let tint = tints.indexOf(v(10));
	if (tint < 0) tint = tints.push(v(10)) - 1;
	if (tint >= TINTS) throw new Error('the birds have more colours than their table can name');
	// The normal comes as two numbers of eleven bits, folded into one.
	const [nu, nv] = [(v(3) % 2048) / 2047, Math.floor(v(3) / 2048) / 2047];
	return [
		place(0) + place(1) * 65536,
		place(2) + whole(v(11), 6) * 2 ** 16 + tint * 2 ** 22 + (v(6) + 1) * 2 ** 28,
		whole(nu, 10) + whole(nv, 10) * 2 ** 10 + whole(v(4), 12) * 2 ** 20,
		whole(v(5), 12) + v(8) * 2 ** 12 + whole(v(9), 7) * 2 ** 22 + v(7) * 2 ** 29
	];
}

/** The shader's reading once more, for gates: the same twelve numbers. */
export function readCorner([x, y, z, w]: readonly number[], tints: readonly number[]): number[] {
	const bits = (n: number, from: number, many: number) => Math.floor(n / 2 ** from) % 2 ** many;
	const place = (n: number) => (part(n, 16) * 2 - 1) * REACH;
	const fold = (n: number) => Math.round(part(n, 10) * 2047);
	return [
		...[place(bits(x!, 0, 16)), place(bits(x!, 16, 16)), place(bits(y!, 0, 16))],
		fold(bits(z!, 0, 10)) + fold(bits(z!, 10, 10)) * 2048,
		...[part(bits(z!, 20, 12), 12), part(bits(w!, 0, 12), 12)],
		...[bits(y!, 28, 4) - 1, bits(w!, 29, 3), bits(w!, 12, 10), part(bits(w!, 22, 7), 7)],
		...[tints[bits(y!, 22, 6)]!, part(bits(y!, 16, 6), 6)]
	];
}

/** Which corner of the list is the same as its last one, `n`; `n` itself when none is. `slots` says
 * where to look: one more than the number of a corner, by what the corner is made of. */
function seat(list: Uint32Array, n: number, slots: Int32Array): number {
	const v = n * 4;
	let hash = 0;
	for (let k = 0; k < 4; k++) hash = Math.imul(hash ^ list[v + k]!, 0x9e3779b1) ^ (hash >>> 15);
	const mask = slots.length - 1;
	for (let at = (hash ^ (hash >>> 16)) & mask; ; at = (at + 1) & mask) {
		const there = slots[at]! - 1;
		if (there < 0) {
			slots[at] = n + 1;
			return n;
		}
		const o = there * 4;
		if (list[o] !== list[v] || list[o + 1] !== list[v + 1]) continue;
		if (list[o + 2] === list[v + 2] && list[o + 3] === list[v + 3]) return there;
	}
}

/** Models one after the other, each filled up to whole chunks. */
export class BirdTable {
	readonly tints: number[] = [];
	/** The corners, each one once, and which of them every chunk is made of. */
	private readonly corners: Uint32Array[] = [];
	private readonly order: Uint32Array[] = [];
	private count = 0;
	private chunks = 0;

	/** Adds a model; gives its first chunk and how many it has. */
	add(data: ArrayLike<number>): { first: number; chunks: number } {
		const many = data.length / NUMBERS;
		const chunks = Math.ceil(many / CORNERS);
		const order = new Uint32Array(chunks * CORNERS);
		const own = new Uint32Array(many * 4);
		const slots = new Int32Array(2 ** Math.ceil(Math.log2(many * 2)));
		let known = 0;
		for (let i = 0; i < many; i++) {
			own.set(packCorner(data, i, this.tints), known * 4);
			const at = seat(own, known, slots);
			if (at === known) known++;
			order[i] = this.count + at;
		}
		// Spare corners repeat the last one, where a triangle has no area.
		order.fill(order[many - 1]!, many);
		this.corners.push(own.slice(0, known * 4));
		this.order.push(order);
		this.count += known;
		this.chunks += chunks;
		return { first: this.chunks - chunks, chunks };
	}

	/** Dots of the picture before the ones that say which corner comes when. */
	get before(): number {
		return this.count;
	}

	texture(): DataTexture {
		const rows = Math.ceil((this.count + (this.chunks * CORNERS) / 4) / WIDTH);
		const all = new Uint32Array(rows * WIDTH * 4);
		let at = 0;
		for (const part of [...this.corners, ...this.order]) {
			all.set(part, at);
			at += part.length;
		}
		const t = new DataTexture(all, WIDTH, rows, RGBAIntegerFormat, UnsignedIntType);
		t.internalFormat = 'RGBA32UI';
		t.minFilter = t.magFilter = NearestFilter;
		t.needsUpdate = true;
		return t;
	}

	/** The colours by their numbers, as light. */
	light(): Float32Array {
		const out = new Float32Array(TINTS * 3);
		const one = (byte: number) => (byte / 255) ** 2.2;
		this.tints.forEach((c, i) => out.set([one(c >> 16), one((c >> 8) & 255), one(c & 255)], i * 3));
		return out;
	}
}

export const READ_BIRD = /* glsl */ `
uniform highp usampler2D uBirds;
uniform int uBirdsBefore;
uvec4 birdDot(int at) {
	return texelFetch(uBirds, ivec2(at % ${WIDTH}, at / ${WIDTH}), 0);
}
uniform vec3 uTints[${TINTS}];
struct Corner {
	vec3 place, normal, plume, tint;
	float stuff, shade, share;
	int bone, other;
};
Corner birdCorner(int corner) {
	uvec4 n = birdDot(int(birdDot(uBirdsBefore + corner / 4)[corner % 4]));
	Corner c;
	c.place = (vec3(n.x & 65535u, n.x >> 16, n.y & 65535u) / 65535.0 * 2.0 - 1.0) * ${REACH.toFixed(1)};
	vec2 f = vec2(n.z & 1023u, (n.z >> 10) & 1023u) / 1023.0 * 2.0 - 1.0;
	vec3 v = vec3(f.x, 1.0 - abs(f.x) - abs(f.y), f.y);
	if (v.y < 0.0) v.xz = (1.0 - abs(v.zx)) * vec2(v.x < 0.0 ? -1.0 : 1.0, v.z < 0.0 ? -1.0 : 1.0);
	c.normal = normalize(v);
	c.plume = vec3(vec2(n.z >> 20, n.w & 4095u) / 4095.0, float(n.y >> 28) - 1.0);
	c.shade = float((n.y >> 16) & 63u) / 63.0;
	c.tint = uTints[int((n.y >> 22) & 63u)];
	c.bone = int((n.w >> 12) & 31u);
	c.other = int((n.w >> 17) & 31u);
	c.share = float((n.w >> 22) & 127u) / 127.0;
	c.stuff = float(n.w >> 29);
	return c;
}
`;
