// How much cloud lies between every place up there and the light, and between it and the open sky:
// one block over the whole repeating field. It is worked out again only when the sun has moved or
// the weather has changed, so the walk through the clouds reads deep shade instead of measuring it.
import {
	LinearFilter,
	RepeatWrapping,
	RGFormat,
	ShaderMaterial,
	UnsignedByteType,
	Vector2,
	WebGL3DRenderTarget,
	type WebGLRenderer
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { type Field, FIELD_GLSL, SPAN } from './cloudfield';
import { FULL } from './skymap';
import { cloud, sky } from './uniforms';

const WIDE = 160;
const HIGH = 20;
/** Metres after which nothing is asked any more: under a low sun the way through is endless. */
const REACH = 3600;
/** A loss of this much fills half a byte. */
const HALF = 4;

/** Reads the block: x is loss towards the light, y loss straight up. */
export const LOSS_GLSL = /* glsl */ `
uniform highp sampler3D uCloudLight;
vec2 lossAt(vec3 p) {
	vec3 at = vec3((p.xz - uDrift) / ${SPAN.toFixed(1)}, (p.y - uSlab.x) / (uSlab.y - uSlab.x));
	vec2 kept = textureLod(uCloudLight, at, 0.0).rg;
	return ${HALF.toFixed(1)} * kept / (1.004 - kept) * step(at.z, 1.0);
}`;

const DRAW = /* glsl */ `
varying vec2 vUv;
${FIELD_GLSL}
uniform vec3 uLightDir;
uniform float uLevel;
float along(vec3 from, vec3 dir, float reach, float steps) {
	float left = max((dir.y > 0.0 ? uSlab.y - from.y : from.y - uSlab.x) / max(abs(dir.y), 1e-3), 0.0);
	float way = min(left, reach), last = 0.0, sum = 0.0;
	for (float i = 1.0; i <= steps; i++) {
		float s = i / steps, to = way * s * (0.35 + 0.65 * s);
		sum += cloudAt(from + dir * (last + to) * 0.5, 1.0, false, 1.0) * (to - last);
		last = to;
	}
	return sum * uStuff.y;
}
void main() {
	vec3 p = vec3(vUv.x * ${SPAN.toFixed(1)}, mix(uSlab.x, uSlab.y, uLevel), vUv.y * ${SPAN.toFixed(1)});
	vec2 loss = vec2(
		along(p, uLightDir, ${REACH.toFixed(1)}, 10.0),
		along(p, vec3(0.0, 1.0, 0.0), ${REACH.toFixed(1)}, 6.0)
	);
	gl_FragColor = vec4(loss / (loss + ${HALF.toFixed(1)}), 0.0, 1.0);
}`;

export class CloudLight {
	readonly target = new WebGL3DRenderTarget(WIDE, WIDE, HIGH, {
		type: UnsignedByteType,
		format: RGFormat,
		minFilter: LinearFilter,
		magFilter: LinearFilter,
		wrapS: RepeatWrapping,
		wrapT: RepeatWrapping,
		depthBuffer: false
	});
	private material = new ShaderMaterial({
		uniforms: {
			...cloud,
			uDrift: { value: new Vector2() },
			uRise: { value: 0 },
			uLightDir: sky.uLightDir,
			uLevel: { value: 0 }
		},
		vertexShader: FULL,
		fragmentShader: DRAW,
		depthTest: false,
		depthWrite: false
	});
	private quad = new FullScreenQuad(this.material);
	private drawn = new Float64Array(8).fill(NaN);
	private now = new Float64Array(8);

	constructor() {
		cloud.uCloudLight.value = this.target.texture;
	}

	/** Works the block out again once the light or the clouds' make has changed enough to see. */
	update(renderer: WebGLRenderer, f: Field): void {
		const { now, drawn } = this;
		const { x, y, z } = sky.uLightDir.value;
		now[0] = x;
		now[1] = y;
		now[2] = z;
		now[3] = f.cover * 2;
		now[4] = f.base / 500;
		now[5] = f.top / 500;
		now[6] = f.dense * 20;
		now[7] = f.broad + f.cell;
		let same = true;
		for (let i = 0; i < 8; i++) same &&= Math.abs(now[i]! - drawn[i]!) < 0.012;
		if (same) return;
		drawn.set(now);
		const before = renderer.getRenderTarget();
		const clears = renderer.autoClear;
		renderer.autoClear = false;
		for (let level = 0; level < HIGH; level++) {
			this.material.uniforms.uLevel!.value = (level + 0.5) / HIGH;
			renderer.setRenderTarget(this.target, level);
			this.quad.render(renderer);
		}
		renderer.autoClear = clears;
		renderer.setRenderTarget(before);
	}

	dispose(): void {
		cloud.uCloudLight.value = null;
		this.target.dispose();
		this.material.dispose();
		this.quad.dispose();
	}
}
