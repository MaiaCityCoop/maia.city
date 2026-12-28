// The one full-screen triangle every step draws with, and the short way to write such a step.
import {
	type BufferGeometry,
	FloatType,
	HalfFloatType,
	type IUniform,
	LinearFilter,
	type Mesh,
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

/** Steps nobody has compiled yet: whoever has time before they are seen does it (ahead.ts). */
export const written = new Set<ShaderMaterial>();

export function step(
	fragmentShader: string,
	uniforms: Record<string, IUniform>,
	defines: Record<string, number | string> = {},
	vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
): ShaderMaterial {
	const material = new ShaderMaterial({
		uniforms,
		defines,
		vertexShader,
		fragmentShader: `varying vec2 vUv;\n${fragmentShader}`,
		depthTest: false,
		depthWrite: false,
		toneMapped: false
	});
	written.add(material);
	return material;
}

/** A number as a shader's text wants it: with a point, and never two signs in a row. */
export function glsl(n: number): string {
	const text = Number.isInteger(n) ? n.toFixed(1) : String(n);
	return n < 0 ? `(${text})` : text;
}

const quad = new FullScreenQuad();
/** The mesh every step is painted with. */
export const sheet = (quad as unknown as { _mesh: Mesh<BufferGeometry, ShaderMaterial> })._mesh;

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
