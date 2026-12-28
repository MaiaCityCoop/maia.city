// From light to a picture, as film does it: exposure, a curve that never clips a white wall or a
// sky, a slight tint for the time of day. A last step smooths what edges are left and gives back
// the bit of sharpness that costs.
import {
	type IUniform,
	LinearFilter,
	type Texture,
	UnsignedByteType,
	Vector2,
	Vector3,
	type WebGLRenderer,
	type WebGLRenderTarget
} from 'three';
import type { Frame } from '../part';
import { glsl, paint, picture, step } from './quad';

/**
 * The eye adapts: a view into a deep, shaded street is developed a little longer than one over
 * sunny roofs. Measured in the frame itself on the smallest copy of the picture, mostly around and
 * below the middle, so a film's second always looks the same and nothing pumps.
 */
const ADAPT = /* glsl */ `
	uniform sampler2D tTiny;
	uniform float uExposure, uAdapt;
	varying vec2 vUv;
	varying float vExposure;
	void main() {
		vUv = uv;
		gl_Position = vec4(position.xy, 0.0, 1.0);
		float sum = 0.0, all = 0.0;
		for (int y = 0; y < 5; y++)
			for (int x = 0; x < 6; x++) {
				vec2 at = (vec2(x, y) + 0.5) / vec2(6.0, 5.0);
				float w = (1.2 - at.y) * (1.0 - abs(at.x - 0.5));
				vec3 c = textureLod(tTiny, at, 0.0).rgb;
				sum += w * log2(max(dot(c, vec3(0.2126, 0.7152, 0.0722)) * uExposure, 1e-4));
				all += w;
			}
		// Measured against a middle grey.
		vExposure = uExposure * clamp(exp2((log2(0.2) - sum / all) * uAdapt), 0.75, 1.8);
	}`;

/**
 * The film's curve, measured against 24 photographs of these places: how many stops under and over
 * middle grey it can hold (AgX's own 16.5 laid a grey veil over everything), AgX's bend as a
 * polynomial from the highest power down, and how deep the paper is. At night a photographer leaves
 * the lens open so that the unlit side of a street still shows: up to `soft` the paper gets shallow.
 */
const FILM = { black: 7.928, stops: 9, paper: 1.5, soft: 0.42 };
const BEND = [15.5, -40.14, 31.96, -6.868, 0.4298, 0.1191, -0.00232];
const bend = BEND.slice(1).reduce(
	(sum, k) => `(${sum}) * c + ${glsl(k)}`,
	`vec3(${glsl(BEND[0]!)})`
);
const between = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};

/** What a grey light becomes on the screen, 0 to 1, as the shader below has it. */
export function greyOf(light: number, night = 0): number {
	const at = (Math.log2(Math.max(light, 1e-10)) + FILM.black) / FILM.stops;
	const c = Math.min(Math.max(at, 0), 1);
	const bent = Math.max(
		BEND.reduce((sum, k) => sum * c + k, 0),
		0
	);
	const paper = FILM.paper + (1 - FILM.paper) * night * (1 - between(0, FILM.soft, bent));
	return bent ** paper;
}

/** What else the film writes beside the colour: how bright it is, for the last step. Whoever gathers
 * frames (gather/) asks for another mark there. */
export type Mark = { head: string; alpha: string; uniforms: Record<string, IUniform> };
const BRIGHT: Mark = { head: '', alpha: 'dot(c, vec3(0.299, 0.587, 0.114))', uniforms: {} };

const develop = ({ head, alpha, uniforms }: Mark) =>
	step(
		/* glsl */ `${head}
		uniform sampler2D tLit, tGlow;
		uniform float uGlow, uColourful, uNightly;
		varying float vExposure;
		uniform vec3 uLights, uShades;
		/** AgX (Troy Sobotka): bright colours pale towards white instead of clipping to neon. */
		vec3 film(vec3 c) {
			const mat3 INTO = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051,
				0.0784335999999992, 0.878468636469772, 0.0784336,
				0.0792237451477643, 0.0791661274605434, 0.879142973793104);
			const mat3 OUT = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438,
				-0.0980208811401368, 1.15190312990417, -0.0980434501171241,
				-0.0990297440797205, -0.0989611768448433, 1.15107367264116);
			c = clamp((log2(max(INTO * c, 1e-10)) + ${glsl(FILM.black)}) / ${glsl(FILM.stops)}, 0.0, 1.0);
			c = ${bend};
			float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
			float paper = mix(${glsl(FILM.paper)}, 1.0, uNightly * (1.0 - smoothstep(0.0, ${glsl(FILM.soft)}, grey)));
			c = pow(max(c, 0.0), mix(uShades, uLights, smoothstep(0.1, 0.8, grey)) * paper);
			grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
			// What lies in the dark has lost most of its colour, on film as in the eye.
			return OUT * (grey + (c - grey) * uColourful * mix(0.45, 1.0, smoothstep(0.0, 0.45, grey)));
		}
		void main() {
			vec3 light = mix(texture2D(tLit, vUv).rgb, texture2D(tGlow, vUv).rgb, uGlow);
			vec3 c = clamp(film(light * vExposure), 0.0, 1.0);
			gl_FragColor = vec4(c, ${alpha});
		}`,
		{
			tLit: { value: null },
			tGlow: { value: null },
			tTiny: { value: null },
			uExposure: { value: 1 },
			uAdapt: { value: 0 },
			uGlow: { value: 0 },
			uColourful: { value: 1 },
			uNightly: { value: 0 },
			/** Exponents, so above 1 is less of a colour. */
			uLights: { value: new Vector3(1, 1, 1) },
			uShades: { value: new Vector3(1, 1, 1) },
			...uniforms
		},
		{},
		ADAPT
	);

/** After Timothy Lottes' FXAA: finds an edge, walks along it to both ends, blends by the slope. */
const finish = () =>
	step(
		/* glsl */ `
		uniform sampler2D tFlat;
		uniform vec2 uPixel;
		uniform float uSharp;
		float bright(vec2 at) { return textureLod(tFlat, at, 0.0).a; }
		vec4 smoothed(vec4 m, float n, float s, float e, float w, float high, float low) {
			float ne = bright(vUv + uPixel), sw = bright(vUv - uPixel);
			float nw = bright(vUv + uPixel * vec2(-1, 1)), se = bright(vUv + uPixel * vec2(1, -1));
			float flatEdge = abs(ne + nw - 2.0 * n) + 2.0 * abs(e + w - 2.0 * m.a) + abs(se + sw - 2.0 * s);
			float uprightEdge = abs(ne + se - 2.0 * e) + 2.0 * abs(n + s - 2.0 * m.a) + abs(nw + sw - 2.0 * w);
			// Second differences across the rows are large where an edge lies flat.
			bool lying = abs(ne + se - 2.0 * e) + 2.0 * abs(n + s - 2.0 * m.a) + abs(nw + sw - 2.0 * w)
				>= flatEdge;
			float a = lying ? n : e, b = lying ? s : w;
			float slopeA = abs(a - m.a), slopeB = abs(b - m.a);
			vec2 over = lying ? vec2(0.0, uPixel.y) : vec2(uPixel.x, 0.0);
			if (slopeB > slopeA) { over = -over; a = b; }
			vec2 along = lying ? vec2(uPixel.x, 0.0) : vec2(0.0, uPixel.y);
			vec2 start = vUv + over * 0.5;
			float mean = 0.5 * (a + m.a), least = 0.25 * max(slopeA, slopeB);
			float gone1 = 0.0, gone2 = 0.0, d1 = 0.0, d2 = 0.0;
			for (int i = 0; i < 9; i++) {
				float pace = i < 4 ? 1.0 : (i < 7 ? 2.0 : 5.0);
				if (abs(d1) < least) { gone1 += pace; d1 = bright(start - along * gone1) - mean; }
				if (abs(d2) < least) { gone2 += pace; d2 = bright(start + along * gone2) - mean; }
				if (abs(d1) >= least && abs(d2) >= least) break;
			}
			float nearer = min(gone1, gone2);
			bool right = ((gone1 < gone2 ? d1 : d2) < 0.0) != (m.a - mean < 0.0);
			float byEdge = right ? 0.5 - nearer / (gone1 + gone2) : 0.0;
			// Lines thinner than a pixel have no edge to walk along; they are blended by contrast.
			float round = (2.0 * (n + s + e + w) + ne + nw + se + sw) / 12.0;
			float thin = smoothstep(0.0, 1.0, clamp(abs(round - m.a) / (high - low), 0.0, 1.0));
			return textureLod(tFlat, vUv + over * max(byEdge, thin * thin * 0.6), 0.0);
		}
		void main() {
			vec4 m = textureLod(tFlat, vUv, 0.0);
			vec4 n = textureLod(tFlat, vUv + vec2(0, uPixel.y), 0.0);
			vec4 s = textureLod(tFlat, vUv - vec2(0, uPixel.y), 0.0);
			vec4 e = textureLod(tFlat, vUv + vec2(uPixel.x, 0), 0.0);
			vec4 w = textureLod(tFlat, vUv - vec2(uPixel.x, 0), 0.0);
			float high = max(m.a, max(max(n.a, s.a), max(e.a, w.a)));
			float low = min(m.a, min(min(n.a, s.a), min(e.a, w.a)));
			vec3 c;
			if (high - low > max(0.045, high * 0.14)) c = smoothed(m, n.a, s.a, e.a, w.a, high, low).rgb;
			else {
				// Sharpened by how much room there is up to white and down to black.
				float room = sqrt(clamp(min(low, 1.0 - high) / max(high, 1e-3), 0.0, 1.0));
				float k = -uSharp * room;
				c = (m.rgb + (n.rgb + s.rgb + e.rgb + w.rgb) * k) / (1.0 + 4.0 * k);
			}
			// Half a step of noise hides the steps of eight bits in a night sky.
			float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
			gl_FragColor = vec4(c + (grain - 0.5) / 255.0, 1.0);
		}`,
		{ tFlat: { value: null }, uPixel: { value: new Vector2() }, uSharp: { value: 0.11 } }
	);

export class Develop {
	private readonly flat = picture({ type: UnsignedByteType, magFilter: LinearFilter });
	private film = develop(BRIGHT);
	private readonly finish = finish();

	constructor(private readonly renderer: WebGLRenderer) {}

	/** Has the film write something else beside the colour, or how bright it is again. */
	marks(mark: Mark = BRIGHT): void {
		// Whoever gathers has a picture of its own for this one; the next to need it makes it again.
		this.flat.dispose();
		this.film.dispose();
		this.film = develop(mark);
	}

	size(width: number, height: number): void {
		this.flat.setSize(width, height);
		(this.finish.uniforms.uPixel!.value as Vector2).set(1 / width, 1 / height);
	}

	render(frame: Frame, lit: Texture, glow: Texture, tiny: Texture): void {
		const { renderer } = this;
		this.expose(frame, lit, glow, tiny, this.flat);
		this.finish.uniforms.tFlat!.value = this.flat.texture;
		paint(renderer, this.finish, null);
	}

	/** The picture as the film has it, not yet on the screen. */
	expose(
		{ sun, air }: Frame,
		lit: Texture,
		glow: Texture,
		tiny: Texture,
		to: WebGLRenderTarget
	): void {
		const { renderer } = this;
		const u = this.film.uniforms;
		const golden = between(-6, 2, sun.altitude) * (1 - between(6, 20, sun.altitude));
		const warm = golden * (1 - 0.8 * air.cover ** 3);
		u.tLit!.value = lit;
		u.tGlow!.value = glow;
		u.uExposure!.value = renderer.toneMappingExposure * (3.05 - 1.66 * air.night);
		u.tTiny!.value = tiny;
		u.uAdapt!.value = 0.6 - 0.45 * air.night;
		u.uGlow!.value = 0.016 + 0.05 * air.night + 0.05 * air.fog;
		u.uNightly!.value = air.night;
		u.uColourful!.value = 1.02 - 0.06 * air.cover ** 3 - 0.06 * air.night + 0.06 * warm;
		(u.uLights!.value as Vector3).set(1 - 0.02 * warm, 1, 1 + 0.05 * warm);
		(u.uShades!.value as Vector3).set(
			1 + 0.04 * air.night,
			1 + 0.01 * air.night,
			1 + 0.06 * warm - 0.04 * air.night
		);
		paint(renderer, this.film, to);
	}

	dispose(): void {
		this.flat.dispose();
		this.film.dispose();
		this.finish.dispose();
	}
}
