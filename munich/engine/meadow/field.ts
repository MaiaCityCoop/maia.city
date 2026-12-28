// Three windows on the ground, one inside the other: half a metre from point to point where blades
// stand, then two and eight metres for lawns seen from a roof or from the air. They are layers of
// one picture, so a shader binds one thing and has the whole city's green.
import {
	DataArrayTexture,
	DataTexture,
	FloatType,
	LinearFilter,
	NearestFilter,
	RedFormat,
	RepeatWrapping,
	RGBAFormat,
	Vector2,
	Vector3
} from 'three';
import type { Box } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import type { Green, GreenAt } from './contract';
import { patchTexture } from './noise';
import { Window } from './window';

export const SIDE = 256;
/** Metres from point to point in each window. */
export const STEPS = [0.5, 2, 8] as const;
/** Questions to the ground a frame may ask, in all windows together: about a millisecond. */
const MOST = 512;

function pictures(data: Uint8Array): DataArrayTexture {
	const texture = new DataArrayTexture(data, SIDE, SIDE, STEPS.length * 2);
	texture.format = RGBAFormat;
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.minFilter = texture.magFilter = LinearFilter;
	texture.needsUpdate = true;
	return texture;
}

/** A place that comes and goes with ground of its own, and says itself what grows on it. */
export type Ground = {
	box: Box;
	holds(x: number, z: number): boolean;
	green: GreenAt;
	height: HeightAt;
};
/** Tells that such a place stands from this frame on, or no longer. */
export type Tells = (there: boolean) => void;

export class Field {
	private readonly windows: Window[];
	private place?: Ground;
	private readonly sent = STEPS.map(() => 0);
	readonly uniforms = {
		uGreen: { value: null as DataArrayTexture | null },
		uFloor: { value: null as DataTexture | null },
		uPatches: { value: patchTexture() },
		uGreenAt: { value: STEPS.map(() => new Vector2()) },
		uMeadowEye: { value: new Vector3() }
	};

	constructor(
		private readonly green: GreenAt,
		private readonly height: HeightAt
	) {
		const layer = SIDE * SIDE * 4;
		const all = new Uint8Array(layer * 2 * STEPS.length);
		this.windows = STEPS.map(
			(step, i) =>
				new Window(
					(x, z, out) => this.asked(this.place, x, z, out),
					i ? null : (x, z) => this.high(this.place, x, z),
					{ side: SIDE, step },
					all.subarray(i * 2 * layer, (i * 2 + 2) * layer)
				)
		);
		this.uniforms.uGreen.value = pictures(all);
		const floor = new DataTexture(this.windows[0]!.floor, SIDE, SIDE, RedFormat, FloatType);
		floor.minFilter = floor.magFilter = NearestFilter;
		this.uniforms.uFloor.value = floor;
	}

	/** Follows the eye, a few rows with every picture. A jump, or a film's cut (`dt` 0) however
	 * short it is, asks about everything at once. */
	update(eye: Vector3, dt = 0): void {
		const { uGreen, uFloor, uGreenAt, uMeadowEye } = this.uniforms;
		uMeadowEye.value.copy(eye);
		this.windows.forEach((window, i) => {
			window.move(eye.x, eye.z, dt > 0 ? MOST : Infinity);
			window.middle(uGreenAt.value[i]!);
			if (this.sent[i] === window.version) return;
			this.sent[i] = window.version;
			uGreen.value!.addLayerUpdate(i * 2);
			uGreen.value!.addLayerUpdate(i * 2 + 1);
			uGreen.value!.needsUpdate = true;
			if (!i) uFloor.value!.needsUpdate = true;
		});
	}

	private asked(place: Ground | undefined, x: number, z: number, out: Green): Green {
		return place?.holds(x, z) ? place.green(x, z, out) : this.green(x, z, out);
	}
	private high(place: Ground | undefined, x: number, z: number): number {
		return place?.holds(x, z) ? place.height(x, z) : this.height(x, z);
	}

	/** Makes room for a place with ground of its own: its lawn lies in the same windows as the city's.
	 * They are asked aside while nobody sees it, around where somebody stands who comes to it, and
	 * change in the frame in which it is told that the place is there. */
	*hosts(place: Ground, x: number, z: number): Generator<void, Tells> {
		let aside: Window[] | undefined = STEPS.map(
			(step, i) =>
				new Window(
					(x, z, out) => this.asked(place, x, z, out),
					i ? null : (x, z) => this.high(place, x, z),
					{ side: SIDE, step }
				)
		);
		for (const window of aside) yield* window.around(x, z);
		return (there) => {
			this.place = there ? place : undefined;
			if (there && aside) this.windows.forEach((window, i) => window.takes(aside![i]!));
			else this.again(place.box);
			aside = undefined;
		};
	}

	/** Something else lies in a box from now on: a tile of the ground has come. */
	again(box: Box): void {
		for (const window of this.windows) window.again(box);
	}

	/** Metres to the border of the green near the eye; far off, only whether there is any. */
	edge(x: number, z: number): number {
		return this.windows[0]!.at(x, z);
	}

	floor(x: number, z: number): number {
		const { side, step } = this.windows[0]!.size;
		const i = (((Math.floor(x / step) % side) + side) % side) as number;
		const j = (((Math.floor(z / step) % side) + side) % side) as number;
		return this.windows[0]!.floor[j * side + i]!;
	}

	dispose(): void {
		const { uGreen, uFloor, uPatches } = this.uniforms;
		for (const texture of [uGreen, uFloor, uPatches]) texture.value?.dispose();
	}
}

export const FIELD_GLSL = /* glsl */ `
uniform mediump sampler2DArray uGreen;
uniform sampler2D uPatches;
uniform vec2 uGreenAt[${STEPS.length}];
struct Green { float edge, wear, damp, shade; vec3 kind; float mow; };
Green greenOf(vec2 p, int window, float step_) {
	vec2 uv = p / (step_ * ${SIDE}.0);
	float l = float(window * 2);
	vec4 look = textureLod(uGreen, vec3(uv, l), 0.0);
	vec4 kind = textureLod(uGreen, vec3(uv, l + 1.0), 0.0);
	// The way of the mower is an angle: between two of them there is no middle.
	float way = texelFetch(uGreen, ivec3(ivec2(floor(p / step_)) & ${SIDE - 1}, window * 2 + 1), 0).a;
	return Green(look.r * 4.0 - 2.0, look.g, look.b, look.a, kind.rgb, way);
}
/** How well the pictures know a place the ground itself calls green: across and along from the
 * middle of the widest one, in halves of it, and the border they tell of. Past its rim it begins
 * anew with what lies two kilometres off, and where a tile has not come yet it says nothing grows. */
float knownGreen(float across, float along, float edge) {
	return (1.0 - smoothstep(0.9, 0.98, max(abs(across), abs(along)))) * smoothstep(-1.9, -1.0, edge);
}
Green greenAt(vec2 p) {
	vec2 a = abs(p - uGreenAt[0]) / ${(STEPS[0] * SIDE * 0.5).toFixed(1)};
	vec2 b = abs(p - uGreenAt[1]) / ${(STEPS[1] * SIDE * 0.5).toFixed(1)};
	float near_ = max(a.x, a.y), wide = max(b.x, b.y);
	int window = near_ < 0.9 ? 0 : wide < 0.93 ? 1 : 2;
	float t = window == 0 ? smoothstep(0.7, 0.9, near_) : window == 1 ? smoothstep(0.8, 0.93, wide) : 0.0;
	Green g = greenOf(p, window, window == 0 ? ${STEPS[0].toFixed(1)} : window == 1 ? ${STEPS[1].toFixed(1)} : ${STEPS[2].toFixed(1)});
	if (t > 0.0) {
		Green h = greenOf(p, window + 1, window == 0 ? ${STEPS[1].toFixed(1)} : ${STEPS[2].toFixed(1)});
		g.edge = mix(g.edge, h.edge, t);
		g.wear = mix(g.wear, h.wear, t);
		g.damp = mix(g.damp, h.damp, t);
		g.shade = mix(g.shade, h.shade, t);
		g.kind = mix(g.kind, h.kind, t);
	}
	return g;
}
/** The same for ground that is green for sure: a lawn like most where the pictures do not know it. */
Green lawnAt(vec2 p) {
	Green g = greenAt(p);
	vec2 off = (p - uGreenAt[2]) / ${(STEPS[2] * SIDE * 0.5).toFixed(1)};
	float known = knownGreen(off.x, off.y, g.edge);
	g.edge = mix(2.0, g.edge, known);
	g.wear *= known;
	g.damp *= known;
	g.shade *= known;
	g.kind = mix(vec3(0.45, 0.0, 0.0), g.kind, known);
	if (known < 0.5) g.mow = 0.0;
	return g;
}
`;
