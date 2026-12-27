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
	// Its alpha belongs to the lamps (render/compose.ts) and goes through as it is.
	vec4 before = texture2D(uPicture, vUv);
	vec3 colour = before.rgb;
	// A kept version's light brings its own haze.
	if (!uOurs) {
		gl_FragColor = before;
		return;
	}
	float deep = texture2D(uDepth, vUv).r;
	vec2 at = vUv * 2.0 - 1.0;
	vec4 there = uRay * vec4(at, deep * 2.0 - 1.0, 1.0);
	vec3 dir = normalize((uRay * vec4(at, 1.0, 1.0)).xyz);
	if (deep < 1.0) {
		vec3 way = there.xyz / there.w;
		vec3 spot = uEye + way;
		float far = length(way);
		// Whoever walks at the rim, as on the Isar in the south, sees what is built there.
		vec3 open_ = mix(colour, pastRim(colour, spot.xz, far * 0.001), smoothstep(350.0, 900.0, far));
		colour = throughAir(open_, uEye, dir, far);
	} else if (dir.y < 0.0) {
		// The river's valley lies lower than the open country: from down there no ray ever meets it,
		// and a way of less than nothing would make light brighter instead of paler.
		float way = uEye.y > LAND_Y ? (uEye.y - LAND_Y) / max(-dir.y, 1e-4) : 60000.0;
		colour = throughAir(colour, uEye, dir, min(way, 60000.0));
		// Far away land and sky melt into one: no line is left between them.
		vec3 level = normalize(vec3(dir.x, 0.0, dir.z));
		colour = mix(colour, mix(behindClouds(level), uGrey, uLid * uLid), smoothstep(12000.0, 60000.0, way));
	} else {
		// Mist of rain lies in the streets; overhead a storm stands out against it. Real fog hides all.
		float seen = uLid * (1.0 - smoothstep(0.0015, 0.006, uThick.y)) * smoothstep(0.0, 0.15, dir.y);
		colour = mix(throughFog(colour, uEye, dir, 60000.0), colour, 0.65 * seen);
	}
	if (uFront) {
		vec4 clouds = texture2D(uCloudView, vUv);
		colour = colour * clouds.a + clouds.rgb;
	}
	// Less than one step of a screen's 256 greys, so that no rings show where fog slowly brightens.
	float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
	gl_FragColor = vec4(colour * (0.993 + 0.014 * grain), before.a);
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
