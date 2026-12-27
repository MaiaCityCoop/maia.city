// Mixes the baked lights into the one that shines now. It is done on the processor, once whenever
// the light has changed enough to see, so a pixel pays for a single look-up however many suns were
// baked.
import { Data3DTexture, HalfFloatType, LinearFilter, RGBAFormat, Vector3 } from 'three';
import type { V3 } from './contract';
import { BRIGHT, type LightFile, type LightMeta, PER_POINT, unroll } from './store';

const whole = new Float32Array(1);
const bits = new Uint32Array(whole.buffer);
/** A half float. The values here are neither endless nor broken, which keeps it short. */
function half(v: number): number {
	whole[0] = v;
	const b = bits[0]!;
	const sign = (b >>> 16) & 0x8000;
	const e = ((b >>> 23) & 255) - 112;
	// Below 0.00006 it has fewer digits, but a dark corner at night must not turn black.
	if (e <= 0) return sign | Math.min(Math.round(Math.abs(v) * 16_777_216), 1023);
	if (e >= 31) return sign | 0x7bff;
	return sign | (e << 10) | ((b >>> 13) & 1023);
}

export class RoomLight {
	readonly meta: LightMeta;
	/** Red, green and blue lie behind each other along z: one texture unit instead of three. */
	readonly texture: Data3DTexture;
	readonly count: number;
	/** What is mixed: a colour for every set. */
	readonly colours: Float32Array;
	/** Mean light where people stand, as it was last mixed. */
	key = 0;
	/** The next step of a mix under way, or -1. */
	private next = -1;
	private readonly bytes: Uint8Array;
	private readonly mixed: Float32Array;
	private readonly out: Uint16Array;
	private readonly drawn: Float32Array;

	constructor({ meta, arrays }: LightFile) {
		this.meta = meta;
		const [w, h, d] = meta.size;
		this.count = w * h * d;
		this.bytes = unroll((arrays.light as Uint8Array).slice(), this.count);
		this.colours = new Float32Array(meta.sets.length * 3);
		this.drawn = new Float32Array(meta.sets.length * 3).fill(-1);
		this.mixed = new Float32Array(this.count * 12);
		this.out = new Uint16Array(this.count * 12);
		this.texture = new Data3DTexture(this.out, w, h, d * 3);
		this.texture.type = HalfFloatType;
		this.texture.format = RGBAFormat;
		this.texture.minFilter = this.texture.magFilter = LinearFilter;
		this.texture.unpackAlignment = 2;
		this.texture.generateMipmaps = false;
	}

	/**
	 * Mixes anew when the wanted colours have moved by more than `slack` of the whole light: bit by
	 * bit over a few frames, or at once without any slack. True when the new light is up.
	 */
	update(slack = 0): boolean {
		const { colours, drawn, meta } = this;
		let [off, all, key] = [0, 0, 0];
		for (let s = 0; s < meta.sets.length; s++) {
			const { key: own } = meta.sets[s]!;
			for (let c = 0; c < 3; c++) {
				const now = colours[s * 3 + c]!;
				off += Math.abs(now - drawn[s * 3 + c]!) * own;
				all += now * own;
			}
			key +=
				own * (0.21 * colours[s * 3]! + 0.72 * colours[s * 3 + 1]! + 0.07 * colours[s * 3 + 2]!);
		}
		this.key = key;
		const first = drawn[0]! < 0;
		if (this.next < 0) {
			if (off <= all * slack && !first) return false;
			drawn.set(colours);
			this.next = 0;
		} else if (!slack) {
			// A still wants the light of this very moment, not the one that is half mixed.
			drawn.set(colours);
			this.next = 0;
		}
		do this.step();
		while (this.next >= 0 && (!slack || first));
		return this.next < 0;
	}

	/** One kind of light, or one colour of the result: a few milliseconds, so no frame waits. */
	private step(): void {
		const { mixed, out, meta, count, drawn } = this;
		const kinds = meta.sets.length;
		if (!this.next) mixed.fill(0);
		while (this.next < kinds) {
			const s = this.next++;
			if (drawn[s * 3]! + drawn[s * 3 + 1]! + drawn[s * 3 + 2]! <= 0) continue;
			this.lay(s, meta.sets[s]!.top);
			return;
		}
		const c = this.next++ - kinds;
		const block = c * count * 4;
		for (let i = 0; i < count; i++)
			for (let k = 0; k < 4; k++) out[block + i * 4 + k] = half(mixed[i * 12 + c * 4 + k]!);
		if (c < 2) return;
		this.next = -1;
		this.texture.needsUpdate = true;
	}

	private lay(s: number, top: number): void {
		const { mixed, bytes, count, drawn } = this;
		const [r, g, b] = [drawn[s * 3]! * top, drawn[s * 3 + 1]! * top, drawn[s * 3 + 2]! * top];
		const at = s * count * PER_POINT;
		for (let i = 0, o = 0; i < count; i++, o += 12) {
			const x = (bytes[at + count * 3 + i]! - 128) / 127;
			const y = (bytes[at + count * 4 + i]! - 128) / 127;
			const z = (bytes[at + count * 5 + i]! - 128) / 127;
			const red = BRIGHT[bytes[at + i]!]! * r;
			const green = BRIGHT[bytes[at + count + i]!]! * g;
			const blue = BRIGHT[bytes[at + count * 2 + i]!]! * b;
			mixed[o]! += red;
			mixed[o + 1]! += red * x;
			mixed[o + 2]! += red * y;
			mixed[o + 3]! += red * z;
			mixed[o + 4]! += green;
			mixed[o + 5]! += green * x;
			mixed[o + 6]! += green * y;
			mixed[o + 7]! += green * z;
			mixed[o + 8]! += blue;
			mixed[o + 9]! += blue * x;
			mixed[o + 10]! += blue * y;
			mixed[o + 11]! += blue * z;
		}
	}

	/** Mean light at a point of the room, as last mixed; for gates and for whoever needs a number. */
	at([x, y, z]: V3): Vector3 {
		const { min, cell, size } = this.meta;
		const near = (v: number, k: number) =>
			Math.min(Math.max(Math.floor((v - min[k]!) / cell), 0), size[k]! - 1);
		const i = near(x, 0) + size[0] * (near(y, 1) + size[1] * near(z, 2));
		return new Vector3(this.mixed[i * 12], this.mixed[i * 12 + 4], this.mixed[i * 12 + 8]);
	}

	dispose(): void {
		this.texture.dispose();
	}
}
