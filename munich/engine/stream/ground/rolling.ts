// The field of the centre around the eye: how far the next kerb and wall are, and where on its lane a
// point of the street lies (engine/ground/kinds.ts). All of it is nine megabytes on the card. Here a
// window of 640 metres rolls along as fine as ever: a place always lies at its own metres modulo the
// window's span, so walking only writes the strips that come into sight. A picture of the whole
// centre, three times coarser, stands for whatever lies outside it or has not come yet.
import { DataTexture, LinearFilter, RepeatWrapping, RGBAFormat, Vector2, Vector3 } from 'three';
import type { WebGLRenderer } from 'three';
import { CORE } from '../../../city/geo';
import { FIELD, LANE_STEPS } from '../../ground/kinds';

/** The channels the shader reads: lane, kerb and wall. How much is lawn the meadow knows itself. */
export const SEEN = [0, 2, 3] as const;
/** Dots of the field in one of the standing picture, and dots along the side of either picture. */
export const COARSER = 3;
export const WIDE = FIELD.size / COARSER;
export const SIDE = 512;
/** Dots the window moves at a time, and from its middle up to which it is looked at: a circle, for
 * its corners lie farther off than any tile that is fetched for it. */
const STEP = 32;
const USED = SIDE / 2 - STEP - 2;

/** A piece of the field: first column and row, how many, and its channels one after the other. */
export type Cut = {
	rect: readonly [column: number, row: number, wide: number, high: number];
	field: Uint8Array;
};

/** What is told where nobody knows better: between two lanes, and no kerb and no wall near. */
const NOTHING = [128 + LANE_STEPS / 2, 255, 255, 255] as const;

/** Channels side by side as the card wants them; the second says that something is known here. `rect`
 * is where they lie in a field of `side` dots. The shader goes on past the edge of the centre as it is
 * there, and a kerb or a wall would run on through half of Munich as a stripe across every street:
 * so the outermost dots say that nothing is known. */
function dots(field: Uint8Array, [x, z, wide, high]: Cut['rect'], side: number): Uint8Array {
	const many = wide * high;
	const out = new Uint8Array(many * 4);
	SEEN.forEach((channel, k) => {
		const [at, times] = [k ? k + 1 : 0, FIELD.steps[channel]!];
		for (let i = 0; i < many; i++) out[i * 4 + at] = Math.min(field[k * many + i]! * times, 255);
	});
	for (let i = 0; i < many; i++) out[i * 4 + 1] = 255;
	for (let r = 0; r < high; r++) {
		const whole = z + r === 0 || z + r === side - 1;
		for (let c = 0; c < wide; c++)
			if (whole || x + c === 0 || x + c === side - 1) out.set(NOTHING, (r * wide + c) * 4);
	}
	return out;
}

function picture(data: Uint8Array | null, wide: number, high: number): DataTexture {
	const made = new DataTexture(data, wide, high, RGBAFormat);
	made.minFilter = made.magFilter = LinearFilter;
	made.needsUpdate = true;
	return made;
}

export class Rolling {
	readonly window = picture(null, SIDE, SIDE);
	readonly wide: DataTexture;
	readonly uniforms;
	private readonly cuts = new Map<string, Cut>();
	private readonly to = new Vector2();
	/** The first column and row of the window. */
	private x = Number.NaN;
	private z = Number.NaN;

	constructor(
		private readonly renderer: Pick<WebGLRenderer, 'copyTextureToTexture'>,
		wide: Uint8Array
	) {
		this.window.name = 'field around the eye';
		this.window.wrapS = this.window.wrapT = RepeatWrapping;
		// The card makes room for it, and nothing is sent.
		this.window.source.dataReady = false;
		this.wide = picture(dots(wide, [0, 0, WIDE, WIDE], WIDE), WIDE, WIDE);
		this.wide.name = 'field of the whole centre';
		this.uniforms = {
			uFieldWide: { value: this.wide },
			uFieldAt: { value: new Vector3(0, 0, -1) }
		};
	}

	/** A piece has come, or goes. */
	add(id: string, cut: Cut): void {
		this.cuts.set(id, cut);
		this.write(cut.rect, cut);
	}
	delete(id: string): void {
		const cut = this.cuts.get(id);
		if (!cut) return;
		this.cuts.delete(id);
		this.write(cut.rect);
	}

	/** Brings the window around a place. */
	move(x: number, z: number): void {
		const middle = (v: number, from: number) => Math.round((v - from) / FIELD.step / STEP) * STEP;
		const [atX, atZ] = [middle(x, CORE.minX), middle(z, CORE.minZ)];
		this.uniforms.uFieldAt.value.set(atX, atZ, USED);
		// At the edge of the centre the window stays inside; what is used of it lies there too.
		const inside = (at: number) => Math.min(Math.max(at - SIDE / 2, 0), FIELD.size - SIDE);
		const [toX, toZ] = [inside(atX), inside(atZ)];
		if (toX === this.x && toZ === this.z) return;
		const [oldX, oldZ] = [this.x, this.z];
		[this.x, this.z] = [toX, toZ];
		const near = Math.abs(toX - oldX) < SIDE && Math.abs(toZ - oldZ) < SIDE;
		if (!near) this.fill([toX, toZ, SIDE, SIDE]);
		if (!near) return;
		// What came into sight: a strip on the left or right, and one above or below.
		const [dx, dz] = [toX - oldX, toZ - oldZ];
		if (dx) this.fill([dx > 0 ? oldX + SIDE : toX, toZ, Math.abs(dx), SIDE]);
		if (dz) this.fill([toX, dz > 0 ? oldZ + SIDE : toZ, SIDE, Math.abs(dz)]);
	}

	private fill(rect: Cut['rect']): void {
		this.write(rect);
		for (const cut of this.cuts.values()) this.write(both(rect, cut.rect), cut);
	}

	/** Writes a piece into the window as far as it lies in it; without a cut, that nothing is known. */
	private write(rect: Cut['rect'], cut?: Cut): void {
		const [x, z, wide, high] = both(rect, [this.x, this.z, SIDE, SIDE]);
		if (!(wide > 0 && high > 0)) return;
		// Where the window's own edge runs through the picture a piece falls apart.
		const [breakX, breakZ] = [SIDE - (x % SIDE), SIDE - (z % SIDE)];
		for (const [i, w] of [
			[0, Math.min(wide, breakX)],
			[breakX, wide - breakX]
		] as const)
			for (const [j, h] of [
				[0, Math.min(high, breakZ)],
				[breakZ, high - breakZ]
			] as const)
				if (w > 0 && h > 0) this.send([x + i, z + j, w, h], cut);
	}

	private send([x, z, wide, high]: Cut['rect'], cut?: Cut): void {
		const data = cut
			? dots(part(cut, x, z, wide, high), [x, z, wide, high], FIELD.size)
			: new Uint8Array(wide * high * 4);
		const own = picture(data, wide, high);
		this.renderer.copyTextureToTexture(own, this.window, null, this.to.set(x % SIDE, z % SIDE));
		own.dispose();
	}

	/** Bytes of the pieces the page keeps. */
	get page(): number {
		return [...this.cuts.values()].reduce((sum, { field }) => sum + field.byteLength, 0);
	}

	dispose(): void {
		this.window.dispose();
		this.wide.dispose();
		this.cuts.clear();
	}
}

/** What two pieces have in common; no width or height if nothing. */
function both(a: Cut['rect'], b: Cut['rect']): Cut['rect'] {
	const [x, z] = [Math.max(a[0], b[0]), Math.max(a[1], b[1])];
	return [x, z, Math.min(a[0] + a[2], b[0] + b[2]) - x, Math.min(a[1] + a[3], b[1] + b[3]) - z];
}

function part({ rect, field }: Cut, x: number, z: number, wide: number, high: number): Uint8Array {
	const [x0, z0, w, h] = rect;
	const out = new Uint8Array(wide * high * SEEN.length);
	for (let k = 0; k < SEEN.length; k++)
		for (let r = 0; r < high; r++) {
			const from = (k * h + z - z0 + r) * w + x - x0;
			out.set(field.subarray(from, from + wide), (k * high + r) * wide);
		}
	return out;
}

const f = (v: number) => v.toFixed(1);
/** For the ground's shader: the field at a place, as if all of it lay there. Outside the centre it
 * goes on as it is at the edge, where nothing is known. */
export const ROLLED = /* glsl */ `
uniform sampler2D uField;
uniform sampler2D uFieldWide;
uniform vec3 uFieldAt;
vec4 rolled(vec2 at) {
	vec2 dot_ = clamp((at - vec2(${f(CORE.minX)}, ${f(CORE.minZ)})) / ${FIELD.step}, 0.5, ${f(FIELD.size - 0.5)});
	if (distance(dot_, uFieldAt.xy) < uFieldAt.z) {
		vec4 near_ = textureLod(uField, dot_ / ${f(SIDE)}, 0.0);
		if (near_.g > 0.999) return near_;
	}
	return textureLod(uFieldWide, dot_ / ${f(FIELD.size)}, 0.0);
}`;
