// How much of the sky each point sees. Two looks are joined: the map of heights for whole houses
// (a street, a courtyard, also those off the screen) and the picture's own depth for what is near
// (a car on the road, a window in its wall). Worked out at half size, smoothed over four by four
// pixels without crossing edges, and applied to ambient light only.
import {
	type DataTexture,
	Matrix4,
	NearestFilter,
	RedFormat,
	RGBAFormat,
	RGFormat,
	type Texture,
	Vector2,
	Vector4,
	type WebGLRenderer,
	type WebGLRenderTarget
} from 'three';
import type { HeightAt } from '../../city/height';
import type { Frame } from '../part';
import { type Crown, CROWNS_GLSL, crownPicture, crownTexture, LEAFY } from './crowns';
import type { Heights } from './heights';
import { exact, paint, picture, READ, step } from './quad';
import { type Level, LEVELS } from './quality';

/** What every step at half size needs to know about the camera. */
export const eye = {
	uRange: { value: new Vector2(0.3, 9000) },
	/** Tangents of half the view, and pixels per radian at half size. */
	uLens: { value: new Vector4() },
	uEye: { value: new Matrix4() },
	/** One pixel of the full picture, in units of the whole. */
	uFull: { value: new Vector2() },
	tFar: { value: null as Texture | null },
	/** 1 where nobody looks at the nearest few metres: the picture then has no room for them, and
	 * whoever reads it takes them for open. */
	uBare: { value: 0 }
};

/** Places and normals from the half-sized depth. */
export const PLACES = /* glsl */ `
uniform highp sampler2D tFar;
uniform vec4 uLens;
uniform mat4 uEye;
uniform vec2 uFull;
float farAt(ivec2 p) {
	return texelFetch(tFar, clamp(p, ivec2(0), textureSize(tFar, 0) - 1), 0).r;
}
vec3 placeAt(ivec2 p) {
	// The small picture holds every other pixel of the full one, so this is where that one lies.
	vec2 at = (vec2(p * 2) + 0.5) * uFull * 2.0 - 1.0;
	float far = farAt(p);
	return vec3(at * uLens.xy * far, -far);
}
/** From the nearer neighbour on each side, so a normal never leans over an edge. */
vec3 normalAt(ivec2 p, vec3 here) {
	vec3 e = placeAt(p + ivec2(1, 0)) - here, w = here - placeAt(p - ivec2(1, 0));
	vec3 n = placeAt(p + ivec2(0, 1)) - here, s = here - placeAt(p - ivec2(0, 1));
	// At the picture's border there is a neighbour on one side only.
	ivec2 last = textureSize(tFar, 0) - 1;
	vec3 across = p.x > 0 && (p.x == last.x || abs(w.z) <= abs(e.z)) ? w : e;
	vec3 along = p.y > 0 && (p.y == last.y || abs(s.z) <= abs(n.z)) ? s : n;
	return normalize(cross(across, along));
}
`;

const shrink = () =>
	step(
		/* glsl */ `
		${READ}
		uniform highp sampler2D tDepth;
		void main() {
			gl_FragColor = vec4(metres(texelFetch(tDepth, ivec2(gl_FragCoord.xy) * 2, 0).r));
		}`,
		{ tDepth: { value: null }, uRange: eye.uRange }
	);

const HOUSES = /* glsl */ `
${CROWNS_GLSL}
uniform sampler2D tHeights;
uniform mat4 uAbove;
uniform float uMetre;
/** Light from a slice of sky above the angle "low", on a surface leaning by a and b. */
float slice(float a, float b, float low) {
	float from = max(low, a < 0.0 ? atan(-a, b) : 0.0);
	if (b <= 0.0) { float until = atan(a, -b); if (until <= from) return 0.0;
		return 0.5 * (a * (until - from + 0.5 * (sin(2.0 * until) - sin(2.0 * from)))
			+ b * (sin(until) * sin(until) - sin(from) * sin(from))); }
	return 0.5 * (a * (1.5707963 - from - 0.5 * sin(2.0 * from)) + b * (1.0 - sin(from) * sin(from)));
}
/** 1 on an open field, near 0 at the foot of a light shaft. */
float skyOver(vec3 at, vec3 up, float turn) {
	float open = 1e-4, seen = 0.0;
	vec3 from = at + up * 0.6;
	// Under a crown its leaves are overhead in every direction; in its upper leaves they are not.
	vec2 own = uLeafy > 0.0 ? crownOver(at.xz, 1.0) : vec2(0.0);
	float over = own.x * smoothstep(1.0, 7.0, own.y - at.y);
	for (int i = 0; i < 4; i++) {
		float angle = (float(i) + turn) * 1.5707963;
		vec2 way = vec2(cos(angle), sin(angle));
		float steepest = 0.0;
		float reach = 2.6 + turn * 1.2;
		vec3 rises = vec3(0.0), covers = vec3(0.0);
		for (int k = 0; k < 5; k++) {
			vec2 spot = (uAbove * vec4(from.x + way.x * reach, 0.0, from.z + way.y * reach, 1.0)).xy;
			float roof = textureLod(tHeights, spot, max(log2(reach * 0.34 * uMetre), 0.0)).r;
			steepest = max(steepest, (roof - from.y) / reach);
			if (uLeafy > 0.0 && k > 0 && k < 4) {
				vec2 crown = crownOver(from.xz + way * reach, reach * 0.34);
				rises[k - 1] = max((crown.y - from.y) / reach, 0.0);
				covers[k - 1] = crown.x;
			}
			reach *= 2.1;
		}
		float a = dot(way, up.xz);
		float free = slice(a, up.y, atan(steepest));
		// Leaves take their share of the sky between the roofs' line and the tops of the trees.
		float walls = steepest * steepest / (1.0 + steepest * steepest);
		vec3 leaves = covers * max(rises * rises / (1.0 + rises * rises) - walls, 0.0) / max(1.0 - walls, 1e-3);
		seen += free * (1.0 - uLeafy * max(over, max(leaves.x, max(leaves.y, leaves.z))));
		open += slice(a, up.y, 0.0);
	}
	return clamp(seen / open, 0.0, 1.0);
}
`;

const NEARBY = /* glsl */ `
/** The share of the half-dome over a point that nothing within a few metres hides. */
float nearby(ivec2 p, vec3 here, vec3 normal, float turn) {
	const float REACH = 0.7;
	float far = -here.z;
	float pixels = min(REACH * uLens.z / far, uLens.w);
	if (pixels < 1.5) return 1.0;
	vec3 eyeward = normalize(-here);
	float shift = fract(turn * 7.0 + 0.37);
	float seen = 0.0;
	for (int i = 0; i < SLICES; i++) {
		float angle = (float(i) + turn) * 3.14159265 / float(SLICES);
		vec3 way = vec3(cos(angle), sin(angle), 0.0);
		vec3 across = way - dot(way, eyeward) * eyeward;
		vec3 axis = normalize(cross(across, eyeward));
		vec3 flatNormal = normal - axis * dot(normal, axis);
		float size = length(flatNormal);
		float lean = sign(dot(across, flatNormal))
			* acos(clamp(dot(flatNormal, eyeward) / max(size, 1e-4), -1.0, 1.0));
		for (int side = -1; side <= 1; side += 2) {
			float low = cos(lean + float(side) * 1.5707963);
			float highest = low;
			for (int k = 0; k < REACHES; k++) {
				float t = (float(k) + shift) / float(REACHES);
				vec2 off = way.xy * float(side) * (t * t * pixels + 1.0);
				vec3 to = placeAt(p + ivec2(round(off))) - here;
				float away = length(to);
				float weight = clamp(1.0 - pow(away / REACH, 2.0), 0.0, 1.0);
				// One's own arm is thin: it hides little of the sky from what lies a hand behind it.
				weight *= mix(1.0, smoothstep(0.3, 1.1, -here.z - to.z), smoothstep(0.03, 0.12, away));
				highest = max(highest, mix(low, dot(to / max(away, 1e-4), eyeward), weight));
			}
			float h = float(side) * acos(clamp(highest, -1.0, 1.0));
			h = lean + clamp(h - lean, -1.5707963, 1.5707963);
			seen += size * (cos(lean) + 2.0 * h * sin(lean) - cos(2.0 * h - lean)) * 0.25;
		}
	}
	return clamp(seen / float(SLICES), 0.0, 1.0);
}
`;

const occlude = ({ slices, reaches }: Level) =>
	step(
		/* glsl */ `
		${READ}
		${PLACES}
		${HOUSES}
		#if SLICES > 0
		${NEARBY}
		#endif
		void main() {
			ivec2 p = ivec2(gl_FragCoord.xy);
			vec3 here = placeAt(p);
			if (-here.z > uRange.y * 0.9) { gl_FragColor = vec4(1.0, -1.0 / here.z, 1.0, 1.0); return; }
			vec3 normal = normalAt(p, here);
			float turn = turned(gl_FragCoord.xy);
			vec3 at = (uEye * vec4(here, 1.0)).xyz;
			float sky = skyOver(at, normalize(mat3(uEye) * normal), turn);
			float close = 1.0;
			#if SLICES > 0
			// Feet, wheels and door frames are finer than the half-sized picture; this makes up for it.
			close = pow(nearby(p, here, normal, turn), 1.7);
			#endif
			gl_FragColor = vec4(sky, -1.0 / here.z, close, 1.0);
		}`,
		{
			...eye,
			tHeights: { value: null },
			uAbove: { value: new Matrix4() },
			uMetre: { value: 1 },
			tCrowns: { value: null },
			uLeafy: { value: 0 }
		},
		{ SLICES: slices, REACHES: Math.max(reaches, 1) }
	);

const smooth = () =>
	step(
		/* glsl */ `
		uniform highp sampler2D tRough;
		uniform int uFrom;
		vec3 at(ivec2 p) { return texelFetch(tRough, clamp(p, ivec2(0), textureSize(tRough, 0) - 1), 0).rgb; }
		/** How the inverse distance changes from one pixel to the next on this very surface. */
		float slope(float here, float before, float after) {
			return abs(after - here) < abs(here - before) ? after - here : here - before;
		}
		void main() {
			ivec2 p = ivec2(gl_FragCoord.xy);
			vec3 here = at(p);
			float dx = slope(here.g, at(p - ivec2(1, 0)).g, at(p + ivec2(1, 0)).g);
			float dy = slope(here.g, at(p - ivec2(0, 1)).g, at(p + ivec2(0, 1)).g);
			vec2 sum = vec2(0.0);
			float all = 0.0;
			for (int y = uFrom; y < uFrom + 4; y++)
				for (int x = uFrom; x < uFrom + 4; x++) {
					vec3 v = at(p + ivec2(x, y));
					// On a plane the inverse distance runs straight, so whatever is off it is not ours.
					float off = abs(v.g - here.g - dx * float(x) - dy * float(y)) / here.g;
					float w = 1.0 / (1.0 + 4000.0 * off * off + 30.0 * off);
					sum += v.rb * w;
					all += w;
				}
			sum /= all;
			gl_FragColor = vec4(sum.x, here.g, sum.y, 1.0);
		}`,
		{ tRough: { value: null }, uFrom: { value: -2 } }
	);

export class Ambient {
	/** Half-sized: metres from the camera. */
	private readonly far: WebGLRenderTarget;
	private readonly half = picture({ minFilter: NearestFilter });
	/** The share of the sky a place sees, one over the metres from the camera, and how open the
	 * nearest few metres are, which the sun feels a little too. */
	readonly seen = picture({ minFilter: NearestFilter });
	private crowns: DataTexture | null = null;
	private readonly shrink = shrink();
	private readonly smooth = smooth();
	/** One for each grade: a grade may come at any moment, and must not stop the picture then. */
	private readonly occlude = new Map(Object.values(LEVELS).map((l) => [l, occlude(l)] as const));

	constructor(
		private readonly renderer: WebGLRenderer,
		private readonly heights: Heights
	) {
		this.far = picture({
			format: RedFormat,
			type: exact(renderer),
			minFilter: NearestFilter,
			magFilter: NearestFilter
		});
	}

	size(width: number, height: number): void {
		eye.uFull.value.set(1 / width, 1 / height);
		const [w, h] = [Math.ceil(width / 2), Math.ceil(height / 2)];
		for (const target of [this.far, this.half, this.seen]) target.setSize(w, h);
	}

	/** Tells it where trees stand; without any the sky is hidden by houses alone. */
	shade(trees: readonly Crown[], height: HeightAt): void {
		this.crowns?.dispose();
		this.crowns = trees.length ? crownTexture(crownPicture(trees, height)) : null;
	}

	/** `lean`: every byte counts (Pipeline). */
	render({ camera, air }: Frame, level: Level, depth: Texture, lean = false): void {
		const { renderer, far } = this;
		this.fit(lean && !level.slices);
		const judge = this.occlude.get(level)!;
		const e = camera.projectionMatrixInverse.elements;
		eye.uRange.value.set(camera.near, camera.far);
		eye.uLens.value.set(e[0]!, e[5]!, far.height / (2 * e[5]!), far.height * 0.22);
		eye.uEye.value.copy(camera.matrixWorld);
		eye.tFar.value = far.texture;
		this.shrink.uniforms.tDepth!.value = depth;
		paint(renderer, this.shrink, far);
		const { uniforms } = judge;
		uniforms.tHeights!.value = this.heights.map.texture;
		uniforms.uAbove!.value = this.heights.view.matrix;
		uniforms.uMetre!.value = 1 / this.heights.view.texel;
		uniforms.tCrowns!.value = this.crowns;
		uniforms.uLeafy!.value = this.crowns ? LEAFY[air.season] : 0;
		paint(renderer, judge, this.seen);
		// Twice, once towards each corner: the second round evens out what edges left of the noise.
		this.even(this.seen, this.half, -2);
		this.even(this.half, this.seen, -1);
	}

	/** Two numbers to a pixel instead of four, where the other two say nothing. */
	private fit(bare: boolean): void {
		eye.uBare.value = bare ? 1 : 0;
		const format = bare ? RGFormat : RGBAFormat;
		if (this.seen.texture.format === format) return;
		for (const target of [this.half, this.seen]) {
			target.texture.format = format;
			target.dispose();
		}
	}

	private even(from: WebGLRenderTarget, to: WebGLRenderTarget, first: number): void {
		this.smooth.uniforms.tRough!.value = from.texture;
		this.smooth.uniforms.uFrom!.value = first;
		paint(this.renderer, this.smooth, to);
	}

	dispose(): void {
		this.crowns?.dispose();
		for (const target of [this.far, this.half, this.seen]) target.dispose();
		for (const own of [this.shrink, this.smooth, ...this.occlude.values()]) own.dispose();
	}
}
