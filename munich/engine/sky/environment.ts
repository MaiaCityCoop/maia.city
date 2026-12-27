// What walls and windows see of the sky: a picture of the whole sphere, blurred by three for every
// roughness, which gives each surface its ambient light and its reflections. It is made again only
// once the sky has changed enough to notice; between two of them its strength follows the light.
import {
	HalfFloatType,
	LinearFilter,
	PMREMGenerator,
	RepeatWrapping,
	type Scene,
	ShaderMaterial,
	Vector2,
	Vector3,
	Vector4,
	EquirectangularReflectionMapping,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Air } from '../part';
import { EVENS, type Light, lampsOut } from './light';
import { MARCH_GLSL } from './march.glsl';
import { FULL } from './skymap';
import { LAMPS } from './walls';
import { cloud, sky } from './uniforms';

const WIDE = 512;

const DRAW = /* glsl */ `
varying vec2 vUv;
uniform vec3 uLand;
uniform float uWhite;
uniform bool uCloudy;
${MARCH_GLSL}
void main() {
	float turn = (vUv.x - 0.5) * 6.2831853, up = (vUv.y - 0.5) * 3.1415927;
	vec3 dir = vec3(cos(up) * cos(turn), sin(up), cos(up) * sin(turn));
	vec3 eye = vec3(0.0, 12.0, 0.0);
	vec3 above = vec3(dir.x, max(dir.y, 0.015), dir.z);
	// The sun itself shines through its own light; its glow is blunted, or it would sparkle twice.
	vec3 light = skyAt(normalize(above), 0.6);
	if (uCloudy && dir.y > 0.0) {
		float way;
		vec4 clouds = cloudsAlong(eye, dir, 60000.0, 0.5, 48, way);
		// A closed cover sheds the light that light.ts gives it, more from above than from the side.
		vec3 cover = uGrey * (1.0 - clouds.a) * (0.72 + 0.6 * dir.y);
		// In fair weather clouds are drawn a little brighter than what they send into the streets.
		light = light * clouds.a + mix(clouds.rgb * 0.8, cover, 0.85 * uLid);
	}
	// The eye sets its white between sun and sky, for this light as for the sun's (light.ts).
	light = mix(light, vec3(dot(light, vec3(0.2126, 0.7152, 0.0722))), ${EVENS});
	light = mix(light, uGrey, uLid * smoothstep(0.1, 0.02, dir.y));
	light = throughFog(light, eye, normalize(above), 60000.0);
	// Low down a street sees walls, not horizon; below it the ground.
	vec3 walls = uLand * mix(vec3(0.27, 0.24, 0.2), vec3(0.4), uWhite * 0.5);
	// At night the lamps between the houses light them, and they light each other.
	walls += uBounce * uNightly * 1.6;
	vec3 ground = uBounce * uNightly * 0.6 + uLand * mix(vec3(0.21, 0.195, 0.175), vec3(0.72, 0.76, 0.82), uWhite);
	light = mix(mix(walls, light, 0.45), light, smoothstep(0.05, 0.3, dir.y));
	light = mix(ground, light, smoothstep(-0.06, 0.02, dir.y));
	gl_FragColor = vec4(light, 1.0);
}`;

export class Environment {
	private picture = new WebGLRenderTarget(WIDE, WIDE / 2, {
		type: HalfFloatType,
		minFilter: LinearFilter,
		magFilter: LinearFilter,
		wrapS: RepeatWrapping,
		depthBuffer: false
	});
	private material = new ShaderMaterial({
		uniforms: {
			...sky,
			...cloud,
			// The clouds of the picture stand still, so that it does not depend on when it was made.
			uDrift: { value: new Vector2() },
			uFlash: { value: sky.uFlash.value.clone() },
			uLaneHigh: { value: 0 },
			uHeld: { value: 0.4 },
			// The glow of the veils round the sun is part of the sun's own light.
			uVeils: { value: new Vector4() },
			uEye: { value: new Vector3() },
			uCloudy: { value: false }
		},
		vertexShader: FULL,
		fragmentShader: DRAW,
		depthTest: false,
		depthWrite: false
	});
	private quad = new FullScreenQuad(this.material);
	private blur: PMREMGenerator;
	private made: ReturnType<PMREMGenerator['fromEquirectangular']> | null = null;
	private drawn = new Float64Array(8).fill(NaN);
	private now = new Float64Array(8);
	private bright = 1;
	private wait = 0;

	constructor(
		private renderer: WebGLRenderer,
		private scene: Scene
	) {
		this.blur = new PMREMGenerator(renderer);
		this.picture.texture.mapping = EquirectangularReflectionMapping;
	}

	/** In steps so small that two neighbours look alike. */
	private changed(air: Air, light: Light): number {
		const { now, drawn } = this;
		const high = light.now.altitude;
		now[0] = high / (high < 12 ? 0.7 : 2.5);
		now[1] = air.cover / 0.05;
		now[2] = air.fog / 0.08;
		now[3] = air.snow / 0.12;
		now[4] = air.rain / 0.15;
		now[5] = air.snowfall / 0.2;
		now[6] = light.clouded() ? 9 : 0;
		now[7] = light.moonlight * 30;
		let most = 0;
		for (let i = 0; i < 8; i++) {
			const step = Math.abs(now[i]! - drawn[i]!);
			most = Math.max(most, Number.isNaN(step) ? 99 : step);
		}
		return most;
	}

	update(air: Air, light: Light): void {
		const { r, g, b } = sky.uLand.value;
		const level = Math.max(0.2126 * r + 0.7152 * g + 0.0722 * b, 1e-4);
		const change = this.changed(air, light);
		this.wait--;
		if (change > 6 || (change > 1 && this.wait <= 0)) {
			this.drawn.set(this.now);
			this.bright = level;
			this.wait = 12;
			this.draw(light.clouded());
		}
		// After sunset lamplight goes from wall to wall, which nothing else in the city works out.
		const dusk = lampsOut(light.now.altitude);
		this.scene.environmentIntensity = ((1 + LAMPS * dusk) * level) / this.bright;
	}

	private draw(clouded: boolean): void {
		const { renderer, material } = this;
		material.uniforms.uCloudy!.value = clouded;
		const before = renderer.getRenderTarget();
		renderer.setRenderTarget(this.picture);
		this.quad.render(renderer);
		renderer.setRenderTarget(before);
		this.made = this.blur.fromEquirectangular(this.picture.texture, this.made);
		renderer.setRenderTarget(before);
		this.scene.environment = this.made.texture;
	}

	dispose(): void {
		this.picture.dispose();
		this.made?.dispose();
		this.blur.dispose();
		this.material.dispose();
		this.quad.dispose();
	}
}
