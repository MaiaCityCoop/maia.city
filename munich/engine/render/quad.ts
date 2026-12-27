// The one full-screen triangle every step draws with, and the short way to write such a step.
import {
	FloatType,
	HalfFloatType,
	type IUniform,
	LinearFilter,
	type RenderTargetOptions,
	ShaderMaterial,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** A target for light: more range than a screen can show, no depth. */
export const picture = (options: RenderTargetOptions = {}) =>
	new WebGLRenderTarget(4, 4, {
		type: HalfFloatType,
		minFilter: LinearFilter,
		magFilter: LinearFilter,
		depthBuffer: false,
		...options
	});

/** Whether targets may hold whole floats; a few phones only manage halves. */
export const exact = (renderer: WebGLRenderer) =>
	renderer.extensions.has('EXT_color_buffer_float') ? FloatType : HalfFloatType;

export const step = (
	fragmentShader: string,
	uniforms: Record<string, IUniform>,
	defines: Record<string, number> = {},
	vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
) =>
	new ShaderMaterial({
		uniforms,
		defines,
		vertexShader,
		fragmentShader: `varying vec2 vUv;\n${fragmentShader}`,
		depthTest: false,
		depthWrite: false,
		toneMapped: false
	});

const quad = new FullScreenQuad();

export function paint(
	renderer: WebGLRenderer,
	material: ShaderMaterial,
	to: WebGLRenderTarget | null
): void {
	renderer.setRenderTarget(to);
	quad.material = material;
	quad.render(renderer);
}

/** Depth as metres from the camera, and the noise that repeats every four pixels. */
export const READ = /* glsl */ `
uniform vec2 uRange;
float metres(float depth) {
	return uRange.x * uRange.y / (uRange.y - depth * (uRange.y - uRange.x));
}
/** 0..1, each value once in every square of four by four pixels. */
float turned(vec2 at) {
	ivec2 p = ivec2(at) & 3;
	int bits = ((p.x ^ p.y) & 1) << 3 | (p.y & 1) << 2 | ((p.x ^ p.y) & 2) | (p.y & 2) >> 1;
	return (float(bits) + 0.5) / 16.0;
}
`;
