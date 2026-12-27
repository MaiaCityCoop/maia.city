// The clouds' shadow on the city: how much of the sun each place loses, as one map that repeats
// like the clouds do. It is looked up on a level 1200 m up, along the sun's direction, exactly as
// cloudLight() in surface.ts does it, and it drifts by an offset, so wind costs nothing.
import {
	LinearFilter,
	RedFormat,
	RepeatWrapping,
	ShaderMaterial,
	UnsignedByteType,
	Vector2,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Air } from '../part';
import { cloudAt, type Field, FIELD_GLSL, SPAN, type Stuff } from './cloudfield';
import { FULL } from './skymap';
import { cloud, sky } from './uniforms';

/** The level the map lies on, the lowest sun it can follow, and its deepest shadow. */
const LEVEL = 1200;
const LOWEST = 0.12;
const DEEPEST = 0.94;
/** Light that is only bent a little inside a cloud still arrives, so shadows are softer. */
const STRAIGHT = 0.5;
/**
 * Within the clouds the ray leans no further than under a sun 35 degrees high. Lower down, towers
 * would shade everything between them and an evening would never see a ray of sun.
 */
const LEAN = 1.43;
const STEPS = 18;
const SIZE = 768;

const DRAW = /* glsl */ `
varying vec2 vUv;
${FIELD_GLSL}
uniform vec3 uLightDir;
void main() {
	vec2 lean = uLightDir.xz / max(uLightDir.y, ${LOWEST});
	lean *= min(1.0, ${LEAN} / max(length(lean), 1e-4));
	float step_ = (uSlab.y - uSlab.x) / ${STEPS}.0, sum = 0.0;
	for (int i = 0; i < ${STEPS}; i++) {
		float y = uSlab.x + (float(i) + 0.5) * step_;
		vec2 at = vUv * ${SPAN.toFixed(1)} + lean * (y - ${LEVEL.toFixed(1)});
		sum += cloudAt(vec3(at.x, y, at.y), 0.0, true, 1.0);
	}
	float loss = sum * step_ * length(vec3(lean, 1.0)) * uStuff.y;
	gl_FragColor = vec4(${DEEPEST} * (1.0 - exp(-loss * ${STRAIGHT})), 0.0, 0.0, 1.0);
}`;

type V3 = readonly [number, number, number];

/** Where a point of the city reads the map, in metres. The same sum as in surface.ts. */
export function readsAt(at: V3, sun: V3): [number, number] {
	const lean = (LEVEL - at[1]) / Math.max(sun[1], LOWEST);
	return [at[0] + sun[0] * lean, at[2] + sun[2] * lean];
}

/** What the map holds there: the twin of the shader above. */
export function shadeOf(stuff: Stuff, f: Field, sun: V3, x: number, z: number): number {
	const slope = Math.max(sun[1], LOWEST);
	const long = Math.max(Math.hypot(sun[0], sun[2]) / slope / LEAN, 1);
	const [a, b] = [sun[0] / slope / long, sun[2] / slope / long];
	const step = (f.top - f.base) / STEPS;
	let sum = 0;
	for (let i = 0; i < STEPS; i++) {
		const y = f.base + (i + 0.5) * step;
		sum += cloudAt(stuff, f, x + a * (y - LEVEL), y, z + b * (y - LEVEL));
	}
	return DEEPEST * (1 - Math.exp(-sum * step * Math.hypot(a, b, 1) * f.dense * STRAIGHT));
}

export class CloudShadow {
	readonly target = new WebGLRenderTarget(SIZE, SIZE, {
		type: UnsignedByteType,
		format: RedFormat,
		minFilter: LinearFilter,
		magFilter: LinearFilter,
		wrapS: RepeatWrapping,
		wrapT: RepeatWrapping,
		depthBuffer: false
	});
	private material = new ShaderMaterial({
		uniforms: { ...cloud, uDrift: { value: new Vector2() }, uLightDir: sky.uLightDir },
		vertexShader: FULL,
		fragmentShader: DRAW,
		depthTest: false,
		depthWrite: false
	});
	private quad = new FullScreenQuad(this.material);
	private drawn = new Float64Array(6).fill(NaN);
	private now = new Float64Array(6);

	/** Draws the map again once the sun or the clouds' make has changed enough to see. */
	update(renderer: WebGLRenderer, air: Air, f: Field): void {
		const { now, drawn } = this;
		const { x, y, z } = sky.uLightDir.value;
		now[0] = x / Math.max(y, LOWEST);
		now[1] = z / Math.max(y, LOWEST);
		now[2] = air.cover * 2;
		now[3] = f.base / 1000;
		now[4] = f.top / 1000;
		now[5] = f.dense * 10;
		let same = true;
		for (let i = 0; i < 6; i++) same &&= Math.abs(now[i]! - drawn[i]!) < 0.008;
		if (same) return;
		drawn.set(now);
		const before = renderer.getRenderTarget();
		renderer.setRenderTarget(this.target);
		this.quad.render(renderer);
		renderer.setRenderTarget(before);
	}

	dispose(): void {
		this.target.dispose();
		this.material.dispose();
		this.quad.dispose();
	}
}
