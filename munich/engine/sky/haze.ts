// The full-screen step that puts air between the eye and the city: blue distance, mist in rain, fog
// that lies low so towers rise out of it. The map's rim turns into open country here. Clouds that
// hang between a high camera and the city are laid over it, and rain and snow fall last.
import {
	type Object3D,
	ShaderMaterial,
	type Texture,
	type WebGLRenderer,
	type WebGLRenderTarget
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Frame } from '../part';
import type { Pass } from '../render/pipeline';
import { AIR_GLSL } from './air.glsl';
import type { Clouds } from './clouds';
import { LAND_GLSL } from './land.glsl';
import type { Falling } from './falling';
import { FULL } from './skymap';
import { sky, view } from './uniforms';

const DRAW = /* glsl */ `
varying vec2 vUv;
uniform mat4 uRay;
uniform vec3 uEye;
uniform sampler2D uPicture, uCloudView;
uniform highp sampler2D uDepth;
uniform bool uFront, uOurs;
${AIR_GLSL}
${LAND_GLSL}
void main() {
	vec3 colour = texture2D(uPicture, vUv).rgb;
	// A kept version's light brings its own haze.
	if (!uOurs) {
		gl_FragColor = vec4(colour, 1.0);
		return;
	}
	float deep = texture2D(uDepth, vUv).r;
	vec2 at = vUv * 2.0 - 1.0;
	vec4 there = uRay * vec4(at, deep * 2.0 - 1.0, 1.0);
	vec3 dir = normalize((uRay * vec4(at, 1.0, 1.0)).xyz);
	if (deep < 1.0) {
		vec3 way = there.xyz / there.w;
		vec3 spot = uEye + way;
		float far = length(way), rim = rimOf(spot.xz);
		if (rim > 0.0) colour = mix(colour, landAt(spot.xz, far * 0.001), rim);
		colour = throughAir(colour, uEye, dir, far);
	} else if (dir.y < 0.0) {
		colour = throughAir(colour, uEye, dir, min((uEye.y - LAND_Y) / max(-dir.y, 1e-4), 60000.0));
	} else colour = throughFog(colour, uEye, dir, 60000.0);
	if (uFront) {
		vec4 clouds = texture2D(uCloudView, vUv);
		colour = colour * clouds.a + clouds.rgb;
	}
	gl_FragColor = vec4(colour, 1.0);
}`;

export class Haze implements Pass {
	private material = new ShaderMaterial({
		uniforms: {
			...sky,
			...view,
			uPicture: { value: null as Texture | null },
			uDepth: { value: null as Texture | null },
			uFront: { value: false },
			uOurs: { value: true }
		},
		vertexShader: FULL,
		fragmentShader: DRAW,
		depthTest: false,
		depthWrite: false
	});
	private quad = new FullScreenQuad(this.material);

	constructor(
		private clouds: Clouds,
		private falling: Falling,
		private heaven: Object3D,
		private weather: Object3D
	) {}

	size(width: number, height: number): void {
		sky.uScreen.value.set(width, height);
		this.clouds.size(width, height);
	}

	render(
		renderer: WebGLRenderer,
		from: { colour: Texture; depth: Texture },
		to: WebGLRenderTarget,
		frame: Frame
	): void {
		const { heaven, weather } = this;
		const front = heaven.visible && weather.visible && this.clouds.front;
		if (front) this.clouds.draw(renderer, frame, from.depth);
		const u = this.material.uniforms;
		u.uPicture!.value = from.colour;
		u.uDepth!.value = from.depth;
		u.uFront!.value = front;
		u.uOurs!.value = heaven.visible;
		renderer.setRenderTarget(to);
		this.quad.render(renderer);
		if (weather.visible) this.falling.draw(renderer, frame, from.depth);
	}

	dispose(): void {
		this.material.dispose();
		this.quad.dispose();
	}
}
