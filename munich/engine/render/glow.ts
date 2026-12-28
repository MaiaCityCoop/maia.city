// The glow around what is bright, as an eye or a lens has it: the picture halved again and again
// and laid back over itself, every size a little. By day it is hardly there; at night it is what
// makes a lamp a lamp.
import {
	CustomBlending,
	OneMinusSrcAlphaFactor,
	RGBFormat,
	SrcAlphaFactor,
	type Texture,
	UnsignedInt101111Type,
	Vector2,
	type WebGLRenderer,
	type WebGLRenderTarget
} from 'three';
import { paint, picture, step } from './quad';

const MOST = 6;
/** Four bytes a pixel are enough for something this soft. */
const small = () => picture({ format: RGBFormat, type: UnsignedInt101111Type });

const halve = () =>
	step(
		/* glsl */ `
		uniform sampler2D tFrom;
		uniform vec2 uPixel;
		uniform float uFirst;
		// A pixel that is no number would swell into a white spot with a black core.
		vec3 at(float x, float y) {
			vec3 c = textureLod(tFrom, vUv + vec2(x, y) * uPixel, 0.0).rgb;
			float all = c.r + c.g + c.b;
			return isnan(all) || isinf(all) ? vec3(0.0) : c;
		}
		vec3 four(vec3 a, vec3 b, vec3 c, vec3 d, float share, inout float all) {
			vec3 mean = (a + b + c + d) * 0.25;
			// In the first halving a single glittering pixel may not light up its whole surroundings.
			float w = share / (1.0 + uFirst * max(mean.r, max(mean.g, mean.b)));
			all += w;
			return mean * w;
		}
		void main() {
			vec3 a = at(-2.0, 2.0), b = at(0.0, 2.0), c = at(2.0, 2.0);
			vec3 d = at(-2.0, 0.0), e = at(0.0, 0.0), f = at(2.0, 0.0);
			vec3 g = at(-2.0, -2.0), h = at(0.0, -2.0), i = at(2.0, -2.0);
			vec3 j = at(-1.0, 1.0), k = at(1.0, 1.0), l = at(-1.0, -1.0), m = at(1.0, -1.0);
			float all = 0.0;
			vec3 sum = four(j, k, l, m, 0.5, all);
			sum += four(a, b, d, e, 0.125, all) + four(b, c, e, f, 0.125, all);
			sum += four(d, e, g, h, 0.125, all) + four(e, f, h, i, 0.125, all);
			gl_FragColor = vec4(min(sum / all, vec3(2000.0)), 1.0);
		}`,
		{ tFrom: { value: null }, uPixel: { value: new Vector2() }, uFirst: { value: 0 } }
	);

/** How much of what is wide goes over what is close. */
const WIDE = 0.62;
/** `onto`: drawn over the closer picture itself instead of into one more. */
const widen = (onto: boolean) => {
	const material = step(
		/* glsl */ `
		uniform sampler2D tFrom, tSmall;
		uniform vec2 uPixel;
		vec3 at(float x, float y) { return textureLod(tSmall, vUv + vec2(x, y) * uPixel, 0.0).rgb; }
		void main() {
			vec3 wide = at(0.0, 0.0) * 4.0
				+ (at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, -1.0) + at(0.0, 1.0)) * 2.0
				+ at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0);
			gl_FragColor = ${
				onto
					? `vec4(wide / 16.0, ${WIDE})`
					: `vec4(mix(textureLod(tFrom, vUv, 0.0).rgb, wide / 16.0, ${WIDE}), 1.0)`
			};
		}`,
		{ tFrom: { value: null }, tSmall: { value: null }, uPixel: { value: new Vector2() } }
	);
	if (onto) {
		material.blending = CustomBlending;
		material.blendSrc = SrcAlphaFactor;
		material.blendDst = OneMinusSrcAlphaFactor;
	}
	return material;
};

export class Glow {
	private readonly down = Array.from({ length: MOST }, small);
	private readonly up = Array.from({ length: MOST - 1 }, small);
	private readonly halve = halve();
	private readonly widen = widen(false);
	private readonly over = widen(true);
	private lean = false;

	constructor(private readonly renderer: WebGLRenderer) {}

	size(width: number, height: number): void {
		const of = (target: WebGLRenderTarget, i: number) =>
			target.setSize(Math.max(width >> (i + 1), 1), Math.max(height >> (i + 1), 1));
		this.down.forEach(of);
		this.up.forEach(of);
	}

	/** The picture at its smallest, from the last call of render. */
	tiny!: Texture;

	/** `lean`: every byte counts (Pipeline), so what is wide goes onto what is close. */
	render(
		lit: Texture,
		width: number,
		height: number,
		levels: number,
		exposure: number,
		lean = false
	): Texture {
		const { renderer, down, halve } = this;
		const [widen, up] = lean ? [this.over, down] : [this.widen, this.up];
		if (lean !== this.lean) for (const target of this.up) target.dispose();
		this.lean = lean;
		let from = lit;
		let [w, h] = [width, height];
		for (let i = 0; i < levels; i++) {
			halve.uniforms.tFrom!.value = from;
			(halve.uniforms.uPixel!.value as Vector2).set(1 / w, 1 / h);
			halve.uniforms.uFirst!.value = i ? 0 : exposure;
			paint(renderer, halve, down[i]!);
			({ texture: from, width: w, height: h } = down[i]!);
		}
		this.tiny = from;
		const { autoClear } = renderer;
		renderer.autoClear = autoClear && !lean;
		for (let i = levels - 2; i >= 0; i--) {
			widen.uniforms.tFrom!.value = lean ? null : down[i]!.texture;
			widen.uniforms.tSmall!.value = from;
			(widen.uniforms.uPixel!.value as Vector2).set(1 / w, 1 / h);
			paint(renderer, widen, up[i]!);
			({ texture: from, width: w, height: h } = up[i]!);
		}
		renderer.autoClear = autoClear;
		return from;
	}

	dispose(): void {
		for (const target of [...this.down, ...this.up]) target.dispose();
		this.halve.dispose();
		this.widen.dispose();
		this.over.dispose();
	}
}
