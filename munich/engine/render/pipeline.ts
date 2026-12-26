// Draws a frame: the scene into a high-range picture with depth, then the full-screen steps, then
// tone mapping onto the screen. Shadows, ambient occlusion, reflections, bloom and grading come in
// here, and nowhere else.
import {
	DepthTexture,
	HalfFloatType,
	LinearFilter,
	type PerspectiveCamera,
	type Scene,
	ShaderMaterial,
	type Texture,
	UnsignedIntType,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Frame } from '../part';

/** A full-screen step on the lit picture, before tone mapping: clouds and fog are such steps. */
export type Pass = {
	render(
		renderer: WebGLRenderer,
		from: { colour: Texture; depth: Texture },
		to: WebGLRenderTarget,
		frame: Frame
	): void;
	size(width: number, height: number): void;
	dispose(): void;
};

const picture = (samples: number) =>
	new WebGLRenderTarget(4, 4, {
		type: HalfFloatType,
		minFilter: LinearFilter,
		magFilter: LinearFilter,
		samples
	});

const develop = () =>
	new ShaderMaterial({
		uniforms: { tPicture: { value: null } },
		vertexShader:
			'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
		fragmentShader: /* glsl */ `
			uniform sampler2D tPicture;
			varying vec2 vUv;
			void main() {
				gl_FragColor = vec4(texture2D(tPicture, vUv).rgb, 1.0);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}`,
		depthTest: false,
		depthWrite: false
	});

export class Pipeline {
	readonly passes: Pass[] = [];
	private lit = picture(4);
	private spare = [picture(0), picture(0)] as const;
	private screen = new FullScreenQuad(develop());

	constructor(
		private renderer: WebGLRenderer,
		private scene: Scene,
		private camera: PerspectiveCamera
	) {
		this.lit.depthTexture = new DepthTexture(4, 4, UnsignedIntType);
	}

	size(width: number, height: number, ratio: number): void {
		this.renderer.setPixelRatio(ratio);
		this.renderer.setSize(width, height, false);
		const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
		this.lit.setSize(w, h);
		for (const target of this.spare) target.setSize(w, h);
		for (const pass of this.passes) pass.size(w, h);
	}

	join(pass: Pass): void {
		pass.size(this.lit.width, this.lit.height);
		this.passes.push(pass);
	}

	render(frame: Frame): void {
		const { renderer } = this;
		// One count for the whole frame: the scene, its shadows and every step after it.
		renderer.info.autoReset = false;
		renderer.info.reset();
		renderer.setRenderTarget(this.lit);
		renderer.render(this.scene, this.camera);
		let colour: Texture = this.lit.texture;
		this.passes.forEach((pass, i) => {
			const to = this.spare[i % 2]!;
			pass.render(renderer, { colour, depth: this.lit.depthTexture! }, to, frame);
			colour = to.texture;
		});
		renderer.setRenderTarget(null);
		(this.screen.material as ShaderMaterial).uniforms.tPicture!.value = colour;
		this.screen.render(renderer);
	}

	dispose(): void {
		for (const pass of this.passes) pass.dispose();
		for (const target of [this.lit, ...this.spare]) target.dispose();
		this.screen.material.dispose();
		this.screen.dispose();
	}
}
