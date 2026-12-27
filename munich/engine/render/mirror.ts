// Wet streets reflect the city. A ray leaves every wet, level pixel and walks through the picture's
// depth until it meets something; what the picture cannot show (beyond its edge, behind a house)
// stays with the sky's own reflection the material already has. Runs only while something is wet.
import { NearestFilter, type Texture, type WebGLRenderer } from 'three';
import type { Frame } from '../part';
import { shared } from '../surface';
import { eye, PLACES } from './ambient';
import { paint, picture, READ, step } from './quad';
import { type Level, LEVELS } from './quality';

/** Hollows that hold water, and the rings that drops leave on it. */
const WATER = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float lumps(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
		mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/** Rings that drops leave on standing water. */
vec2 drops(vec2 at) {
	vec2 lean = vec2(0.0);
	for (int i = 0; i < 2; i++) {
		vec2 p = at * (2.6 + float(i) * 1.7) + float(i) * 17.3;
		vec2 cell = floor(p);
		float when = uTime * 1.3 + hash(cell) * 7.0;
		float age = fract(when);
		vec2 middle = 0.5 + 0.3 * (vec2(hash(cell + floor(when)), hash(cell - floor(when))) - 0.5);
		vec2 to = fract(p) - middle;
		float away = length(to);
		float ring = sin((away - age * 0.5) * 60.0) * smoothstep(0.09, 0.0, abs(away - age * 0.5));
		lean += to / max(away, 1e-3) * ring * (1.0 - age);
	}
	return lean;
}`;

/** Walks a ray through the picture's depth; true with the place in the picture where it ends. */
const WALK = /* glsl */ `
vec2 onScreen(vec3 p) { return p.xy / (-p.z * uLens.xy) * 0.5 + 0.5; }
bool met(vec3 here, vec3 from, vec3 way, float turn, out vec2 uv) {
	float reach = min(140.0, -here.z * 6.0 + 25.0);
	if (from.z + way.z * reach > -uRange.x * 2.0)
		reach = (-uRange.x * 2.0 - from.z) / way.z;
	vec3 to = from + way * reach;
	vec2 a = onScreen(from), b = onScreen(to);
	float nearA = 1.0 / -from.z, nearB = 1.0 / -to.z;
	float last = 0.0, hit = -1.0;
	vec2 size = vec2(textureSize(tFar, 0));
	for (int i = 1; i <= STEPS; i++) {
		// Short steps first: most of what a street shows stands right behind it.
		float t = (float(i) - 1.0 + turn) / float(STEPS);
		t *= t;
		vec2 at = mix(a, b, t);
		if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) break;
		float ray = 1.0 / mix(nearA, nearB, t);
		float there = farAt(ivec2(at * size));
		float behind = ray - there;
		if (behind > 0.0 && behind < 1.5 + ray * 0.12) { hit = t; break; }
		last = t;
	}
	if (hit < 0.0) {
		// Nothing in the way: the ray ends in the sky, if the picture shows it there.
		uv = onScreen(here + way * 4000.0);
		if (way.z > -0.02 || uv.y > 1.0 || uv.x < 0.0 || uv.x > 1.0) return false;
		return farAt(ivec2(uv * size)) >= uRange.y * 0.6;
	}
	for (int i = 0; i < 5; i++) {
		float t = 0.5 * (last + hit);
		float ray = 1.0 / mix(nearA, nearB, t);
		if (ray > farAt(ivec2(mix(a, b, t) * size))) hit = t; else last = t;
	}
	uv = mix(a, b, hit);
	return true;
}`;

const trace = (steps: number) =>
	step(
		/* glsl */ `
		${READ}
		${PLACES}
		uniform sampler2D tLit;
		uniform float uWet, uSnow, uTime, uRain;
		${WATER}
		${WALK}
		void main() {
			ivec2 p = ivec2(gl_FragCoord.xy);
			vec3 here = placeAt(p);
			gl_FragColor = vec4(0.0);
			float far = -here.z;
			if (far > 900.0) return;
			mat3 turnBack = transpose(mat3(uEye));
			vec3 normal = normalAt(p, here);
			float level = (mat3(uEye) * normal).y;
			if (level < 0.93) return;
			vec3 at = (uEye * vec4(here, 1.0)).xyz;
			// Water stands in the hollows; between them the stone is only damp.
			// Small shapes blur into their mean before they get finer than a pixel.
			float close = smoothstep(70.0, 12.0, far);
			float pool = smoothstep(0.4 - 0.2 * (1.0 - close), 0.6 + 0.25 * (1.0 - close),
				lumps(at.xz * 0.35) * 0.65 + mix(0.5, lumps(at.xz * 1.9), close) * 0.35);
			float wet = uWet * (1.0 - uSnow);
			float rough = mix(0.075, 0.012, pool);
			float turn = turned(gl_FragCoord.xy);
			float spin = fract(turn * 7.0 + 0.4) * 6.2831853;
			vec2 lean = vec2(cos(spin), sin(spin)) * rough * sqrt(turn);
			lean += drops(at.xz) * uRain * 0.05 * smoothstep(30.0, 6.0, far) * mix(0.35, 1.0, pool);
			vec3 up = turnBack * normalize(vec3(lean.x, 1.0, lean.y));
			vec3 toEye = normalize(-here);
			vec3 way = reflect(-toEye, up);
			float facing = clamp(dot(turnBack * vec3(0, 1, 0), toEye), 0.0, 1.0);
			// A little more than Fresnel's law for still water: the film also fills the stone's pores.
			float shine = min(0.03 + 1.1 * pow(1.0 - facing, 4.4), 0.92) * mix(0.55, 1.0, pool) * wet;
			if (shine < 0.01) return;
			vec2 uv;
			if (!met(here, here + up * (0.02 + far * 0.002), way, turn, uv)) return;
			vec2 rim = smoothstep(vec2(0.0), vec2(0.12, 0.08), 0.5 - abs(uv - 0.5));
			float trust = rim.x * rim.y * smoothstep(900.0, 500.0, far);
			vec3 light = min(textureLod(tLit, uv, 0.0).rgb, vec3(60.0));
			gl_FragColor = vec4(light, 1.0) * shine * trust;
		}`,
		{
			...eye,
			tLit: { value: null },
			uWet: shared.uWet,
			uSnow: shared.uSnow,
			uTime: shared.uTime,
			uRain: { value: 0 }
		},
		{ STEPS: Math.max(steps, 1) }
	);

const soften = () =>
	step(
		/* glsl */ `
		${PLACES}
		uniform sampler2D tRough;
		void main() {
			ivec2 p = ivec2(gl_FragCoord.xy);
			ivec2 most = textureSize(tRough, 0) - 1;
			float here = farAt(p);
			vec4 sum = vec4(0.0);
			float all = 0.0;
			for (int y = -2; y < 2; y++)
				for (int x = -2; x < 2; x++) {
					ivec2 q = clamp(p + ivec2(x, y), ivec2(0), most);
					float w = 1.0 / (0.05 + 12.0 * abs(farAt(q) - here) / here);
					vec4 v = texelFetch(tRough, q, 0);
					// One lamp caught by one ray must not outshine its neighbours.
					w /= 1.0 + max(v.r, max(v.g, v.b));
					sum += v * w;
					all += w;
				}
			gl_FragColor = sum / all;
		}`,
		{ ...eye, tRough: { value: null } }
	);

export class Mirror {
	private readonly rough = picture({ minFilter: NearestFilter });
	private readonly smooth = picture();
	private readonly soften = soften();
	/** One for each grade that reflects, there before the first rain. */
	private readonly trace = new Map(
		Object.values(LEVELS)
			.filter((l) => l.mirror)
			.map((l) => [l, trace(l.mirror)] as const)
	);
	private wide = 4;
	private high = 4;

	constructor(private readonly renderer: WebGLRenderer) {}

	size(width: number, height: number): void {
		this.wide = Math.ceil(width / 2);
		this.high = Math.ceil(height / 2);
	}

	/** The reflected light with its share in alpha, or nothing on a dry day. */
	render({ air }: Frame, level: Level, lit: Texture): Texture | null {
		if (air.wet < 0.02 || !level.mirror) return null;
		const walk = this.trace.get(level)!;
		// Its pictures take up memory only once it has rained.
		this.rough.setSize(this.wide, this.high);
		this.smooth.setSize(this.wide, this.high);
		const { uniforms } = walk;
		uniforms.tLit!.value = lit;
		uniforms.uRain!.value = air.rain;
		paint(this.renderer, walk, this.rough);
		this.soften.uniforms.tRough!.value = this.rough.texture;
		paint(this.renderer, this.soften, this.smooth);
		return this.smooth.texture;
	}

	dispose(): void {
		this.rough.dispose();
		this.smooth.dispose();
		this.soften.dispose();
		for (const walk of this.trace.values()) walk.dispose();
	}
}
