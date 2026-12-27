// The sky as still water mirrors it: every direction above the horizon with its clouds, in one
// picture. The city's own picture of the sky is made for streets and shows walls low down; over a
// lake the sky goes on to the horizon. Drawn whole after a cut and in eighths while time runs, so
// the mirrored clouds drift with the real ones and cost next to nothing.
import {
	HalfFloatType,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	ShaderMaterial,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { MARCH_GLSL } from '../../sky/march.glsl';
import { FULL } from '../../sky/skymap';
import { cloud, sky } from '../../sky/uniforms';

const WIDE = 1024;
const HIGH = 256;
const PARTS = 8;

/** Where a direction lies in the picture; more room for the low sky, which water shows most. */
export const SKY_ROUND_GLSL = /* glsl */ `
uniform sampler2D tSkyRound;
vec3 skyRound(vec3 dir, float lod) {
	float up = sqrt(clamp(asin(clamp(dir.y, 0.0, 1.0)) / 1.5707963, 0.0, 1.0));
	vec2 at = vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, up);
	// Read by level, or the seam where the angle jumps would show as a line.
	return textureLod(tSkyRound, at, lod).rgb;
}`;

const DRAW = /* glsl */ `
varying vec2 vUv;
uniform vec3 uEye;
${MARCH_GLSL}
void main() {
	float turn = (vUv.x - 0.5) * 6.2831853, up = vUv.y * vUv.y * 1.5707963;
	vec3 dir = vec3(cos(up) * cos(turn), sin(up), cos(up) * sin(turn));
	vec3 light = skyAt(dir, 0.7);
	float way;
	vec4 clouds = cloudsAlong(uEye, dir, 60000.0, 0.5, 40, way);
	light = light * clouds.a + clouds.rgb;
	light = mix(light, uGrey, uLid * smoothstep(0.1, 0.02, dir.y));
	gl_FragColor = vec4(throughFog(light, uEye, dir, 60000.0), 1.0);
}`;

export class SkyRound {
	private readonly target = new WebGLRenderTarget(WIDE, HIGH, {
		type: HalfFloatType,
		minFilter: LinearMipmapLinearFilter,
		magFilter: LinearFilter,
		wrapS: RepeatWrapping,
		generateMipmaps: true,
		depthBuffer: false
	});
	private readonly material = new ShaderMaterial({
		uniforms: { ...sky, ...cloud },
		vertexShader: FULL,
		fragmentShader: DRAW,
		depthTest: false,
		depthWrite: false
	});
	private readonly quad = new FullScreenQuad(this.material);
	readonly uniform = { value: this.target.texture };
	private part = 0;
	private drawn = false;

	/** `whole` after a cut or a change of the light. */
	update(renderer: WebGLRenderer, whole: boolean): void {
		const { target } = this;
		const before = renderer.getRenderTarget();
		const all = whole || !this.drawn;
		const wide = WIDE / PARTS;
		target.scissorTest = !all;
		target.scissor.set(this.part * wide, 0, wide, HIGH);
		target.texture.generateMipmaps = all || this.part === PARTS - 1;
		renderer.setRenderTarget(target);
		this.quad.render(renderer);
		renderer.setRenderTarget(before);
		this.part = (this.part + 1) % PARTS;
		this.drawn = true;
	}

	dispose(): void {
		this.target.dispose();
		this.material.dispose();
		this.quad.dispose();
	}
}
