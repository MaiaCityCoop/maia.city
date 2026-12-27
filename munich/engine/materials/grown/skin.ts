// What grows on the loom: colour as light, height in metres and roughness. At the end it is brought
// to the true average colour and shine of its surface, and its slopes are worked out from the
// height, so that bumps and depth can never tell two different stories.
import { lookOf, type MaterialName } from '../names';
import type { Level } from '../squeeze';
import { average, clamp, type Field, type Loom, share } from './field';

export type Colour = readonly [number, number, number];
export type Skin = {
	/** Red, green and blue of every texel, as light. */
	colour: Float32Array;
	height: Field;
	rough: Field;
};
/** Brought to its numbers: lean is right and up, depth is 1 on top and 0 at the bottom. */
export type Done = {
	side: number;
	colour: Float32Array;
	lean: Float32Array;
	rough: Field;
	depth: Field;
};

const light = (s: number) => (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
export const toEye = (v: number) =>
	v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055;
/** '#93634f' as light. */
export function colourOf(hex: string): Colour {
	const n = Number.parseInt(hex.slice(1), 16);
	return [light((n >> 16) / 255), light(((n >> 8) & 255) / 255), light((n & 255) / 255)];
}

/** A surface that is painted texel by texel: `paint` writes red, green, blue. */
export function painted(
	loom: Loom,
	paint: (i: number, out: [number, number, number], x: number, y: number) => void
): Float32Array {
	const { side } = loom;
	const colour = new Float32Array(side * side * 3);
	const out: [number, number, number] = [0, 0, 0];
	for (let y = 0, i = 0; y < side; y++)
		for (let x = 0; x < side; x++, i++) {
			paint(i, out, x, y);
			colour[i * 3] = out[0];
			colour[i * 3 + 1] = out[1];
			colour[i * 3 + 2] = out[2];
		}
	return colour;
}

/** Lays a colour over what is there, `much` from 0 to 1. */
export function over(out: [number, number, number], colour: Colour, much: number): void {
	for (let c = 0; c < 3; c++) out[c] = out[c]! + (colour[c]! - out[c]!) * much;
}
export function times(out: [number, number, number], by: number): void {
	out[0] *= by;
	out[1] *= by;
	out[2] *= by;
}

/** Only a share of the light gets into a hollow, but there it goes from wall to wall and takes on
 * their colour: a crack between red bricks is a deeper red, not grey. */
export function sunk(out: number[], open: number): void {
	for (let c = 0; c < 3; c++) out[c]! *= open / (1 - Math.min(0.95, out[c]!) * (1 - open));
}

/** Roughness round 0 that goes with lightness: `follows` of -1 makes every dark spot dull, +1 every
 * bright one, and 0 leaves shine to itself. The spread is a share of the whole scale. */
export function shone(loom: Loom, colour: Float32Array, [spread, follows]: number[]): Field {
	const own = loom.noise(loom.texel * 24, { octaves: 5, gain: 0.75 });
	const eye = own.map((_, i) =>
		toEye(0.2126 * colour[i * 3]! + 0.7152 * colour[i * 3 + 1]! + 0.0722 * colour[i * 3 + 2]!)
	);
	const mean = average(eye);
	const wide = Math.sqrt(average(eye.map((v) => (v - mean) ** 2))) || 1;
	const rest = Math.sqrt(1 - follows! ** 2);
	return own.map((o, i) => (((eye[i]! - mean) / wide) * follows! + o * 1.6 * rest) * spread!);
}

/** The slopes of a relief in metres, as the sideways lean of its surface. */
function leanOf(loom: Loom, height: Field): Float32Array {
	const { side, texel } = loom;
	const out = new Float32Array(side * side * 2);
	for (let y = 0, i = 0; y < side; y++) {
		const [up, down] = [((y + side - 1) % side) * side, ((y + 1) % side) * side];
		const row = y * side;
		for (let x = 0; x < side; x++, i++) {
			const dx = (height[row + ((x + 1) % side)]! - height[row + ((x + side - 1) % side)]!) / 2;
			const dy = (height[up + x]! - height[down + x]!) / 2;
			const long = Math.hypot(dx, dy, texel);
			out[i * 2] = -dx / long;
			out[i * 2 + 1] = -dy / long;
		}
	}
	return out;
}

/** Brings the average to the true colour; the brightest spots bend instead of burning out. */
function brought(colour: Float32Array, hex: number): Float32Array {
	const aim = colourOf(`#${hex.toString(16).padStart(6, '0')}`);
	const bend = (x: number) => (x < 0.8 ? x : 0.8 + 0.2 * (1 - Math.exp((0.8 - x) / 0.2)));
	const gain = [1, 1, 1];
	const out = new Float32Array(colour.length);
	for (let turn = 0; turn < 4; turn++) {
		const sum = [0, 0, 0];
		for (let i = 0; i < colour.length; i++) {
			const v = bend(Math.max(0, colour[i]!) * gain[i % 3]!);
			out[i] = v;
			sum[i % 3]! += v;
		}
		for (let c = 0; c < 3; c++) gain[c]! *= (aim[c]! * colour.length) / 3 / Math.max(1e-6, sum[c]!);
	}
	return out;
}

export function finished(loom: Loom, skin: Skin, name: MaterialName): Done {
	const look = lookOf(name);
	const [low, high] = [share(skin.height, 0.005), share(skin.height, 0.995)];
	const [dull, deep] = [average(skin.rough), Math.max(1e-5, high - low)];
	return {
		side: loom.side,
		colour: brought(skin.colour, look.colour),
		lean: leanOf(loom, skin.height),
		rough: skin.rough.map((v) => clamp(look.rough + v - dull, 0.04, 1)),
		depth: skin.height.map((v) => clamp((v - low) / deep))
	};
}

/** The same as two times four bytes, the way engine/materials/squeeze.ts takes it. */
export function levelOf({ side, colour, lean, rough, depth }: Done): Level {
	const photo = new Uint8Array(side * side * 4);
	const relief = new Uint8Array(side * side * 4);
	const byte = (v: number) => Math.round(clamp(v) * 255);
	for (let i = 0; i < side * side; i++) {
		for (let c = 0; c < 3; c++) photo[i * 4 + c] = byte(toEye(colour[i * 3 + c]!));
		photo[i * 4 + 3] = byte(rough[i]!);
		relief[i * 4] = byte(lean[i * 2]! / 2 + 0.5);
		relief[i * 4 + 1] = byte(lean[i * 2 + 1]! / 2 + 0.5);
		relief[i * 4 + 2] = byte(depth[i]!);
		relief[i * 4 + 3] = 255;
	}
	return { side, photo, lean: relief };
}
