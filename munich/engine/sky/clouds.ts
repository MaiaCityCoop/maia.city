// The clouds as the camera sees them: marched at half the screen's width and height, then smoothed
// with the picture before it. From the street they are drawn before the city and shown by the sky's
// dome, so that roofs keep their clean edges against them. Once the camera hangs as high as the
// clouds themselves they are drawn after the city, behind its depth.
import {
	HalfFloatType,
	LinearFilter,
	Matrix4,
	ShaderMaterial,
	type Texture,
	Vector2,
	Vector3,
	type WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Air, Frame } from '../part';
import { shared } from '../surface';
import { CURL, type Field, fieldOf, SPAN } from './cloudfield';
import { CloudLight } from './cloudlight';
import { CloudShadow } from './cloudshadow';
import { MARCH_GLSL } from './march.glsl';
import { blockTexture, mapTexture } from './noise';
import { FULL } from './skymap';
import { cloud, sky, view } from './uniforms';
import { Veil } from './veil';

const LOOK = /* glsl */ `
varying vec2 vUv;
uniform mat4 uRay;
uniform vec3 uEye;
uniform highp sampler2D uDepth;
uniform float uFront, uRound;
uniform int uSteps;
${MARCH_GLSL}
void main() {
	vec2 at = vUv * 2.0 - 1.0;
	vec4 there = uRay * vec4(at, 1.0, 1.0);
	vec3 dir = normalize(there.xyz);
	float most = 60000.0;
	if (uFront > 0.5) {
		float deep = textureLod(uDepth, vUv, 0.0).r;
		vec4 hit = uRay * vec4(at, deep * 2.0 - 1.0, 1.0);
		if (deep < 1.0) most = length(hit.xyz / hit.w);
		else if (dir.y < 0.0) most = -uEye.y / dir.y;
	} else if (dir.y < 0.004) {
		gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
		return;
	}
	// Every pixel starts its strides elsewhere; the next step smooths the grain away.
	float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))
		+ uRound * 0.61803399);
	float way;
	gl_FragColor = cloudsAlong(uEye, dir, most, start, uSteps, way);
}`;

const SMOOTH = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uNew, uOld;
uniform vec2 uTexel;
uniform mat4 uRay, uWas;
uniform vec3 uEye, uShift;
uniform vec4 uSlab;
uniform float uKeep;
void main() {
	vec4 here = texture2D(uNew, vUv), low = here, high = here, soft = here * 0.25;
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
		if (i == 0 && j == 0) continue;
		vec4 near = texture2D(uNew, vUv + vec2(i, j) * uTexel);
		low = min(low, near);
		high = max(high, near);
		soft += near * (i == 0 || j == 0 ? 0.125 : 0.0625);
	}
	// A single picture keeps half its grain: smoothed fully, every rim turns to cotton wool.
	gl_FragColor = mix(here, soft, 0.5);
	if (uKeep <= 0.0) return;
	vec3 dir = normalize((uRay * vec4(vUv * 2.0 - 1.0, 1.0, 1.0)).xyz);
	float way = uEye.y < uSlab.x ? (uSlab.x + 250.0 - uEye.y) / max(dir.y, 0.03) : 1500.0;
	vec4 was = uWas * vec4(uEye + dir * way - uShift, 1.0);
	vec2 at = was.xy / was.w * 0.5 + 0.5;
	if (was.w <= 0.0 || any(lessThan(at, vec2(0.0))) || any(greaterThan(at, vec2(1.0)))) return;
	gl_FragColor = mix(mix(here, soft, 0.25), clamp(texture2D(uOld, at), low, high), uKeep);
}`;

const buffer = () =>
	new WebGLRenderTarget(4, 4, {
		type: HalfFloatType,
		minFilter: LinearFilter,
		magFilter: LinearFilter,
		depthBuffer: false
	});

const step = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']) =>
	new FullScreenQuad(
		new ShaderMaterial({
			uniforms,
			vertexShader: FULL,
			fragmentShader,
			depthTest: false,
			depthWrite: false
		})
	);

/** Metres a second the clouds move: the wind blows harder up there than in the street. */
const speed = (wind: number) => 5 + wind * 1.2;

/** How many pictures one still is made of. */
const STILL = 4;

/** And how fast the small billows climb in them. */
const CLIMB = 1.3;

export class Clouds {
	/** Whether the camera is so high that clouds stand between it and the city. */
	front = false;
	readonly field = {} as Field;
	private shadow = new CloudShadow();
	private light = new CloudLight();
	readonly veil = new Veil();
	private raw = buffer();
	private kept = [buffer(), buffer()] as [WebGLRenderTarget, WebGLRenderTarget];
	private own = {
		uDepth: { value: null as Texture | null },
		uFront: { value: 0 },
		uRound: { value: 0 },
		uSteps: { value: 64 },
		uNew: { value: this.raw.texture },
		uOld: { value: null as Texture | null },
		uTexel: { value: new Vector2() },
		uWas: { value: new Matrix4() },
		uShift: { value: new Vector3() },
		uKeep: { value: 0 }
	};
	private look = step(LOOK, { ...sky, ...cloud, ...view, ...this.own });
	private smooth = step(SMOOTH, { ...sky, ...cloud, ...view, ...this.own });
	private was = new Matrix4();
	private moved = new Vector2();
	private last = NaN;
	private share = 2;
	private full = new Vector2(4, 4);

	constructor() {
		cloud.uCloudBlock.value = blockTexture();
		cloud.uCloudMap.value = mapTexture();
		shared.uClouds.value = this.shadow.target.texture;
		shared.uCloudSpan.value = SPAN;
	}

	size(width: number, height: number): void {
		this.full.set(width, height);
		const [w, h] = [Math.ceil(width / this.share), Math.ceil(height / this.share)];
		for (const target of [this.raw, ...this.kept]) target.setSize(w, h);
		this.own.uTexel.value.set(1 / w, 1 / h);
		this.last = NaN;
	}

	/** Moves and shapes the clouds for a frame, and draws them unless the city must come first. */
	update(renderer: WebGLRenderer, frame: Frame): void {
		const { air, camera, sun } = frame;
		const share = frame.quality === 'low' ? 3 : 2;
		if (share !== this.share) {
			this.share = share;
			this.size(this.full.x, this.full.y);
		}
		const f = this.make(renderer, air, sun.altitude);
		// How many metres a pixel of this picture covers per metre of distance.
		const pixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / this.raw.height;
		cloud.uStuff.value.set(f.soft, f.dense, f.bite, pixel);
		this.drift(frame);
		this.shadow.update(renderer, air, f);
		shared.uCloudAt.value.copy(cloud.uDrift.value).multiplyScalar(-1);
		shared.uCloudDark.value = Math.min(Math.max((sun.altitude + 1) / 7, 0), 1);
		this.front = camera.position.y > f.base - 80;
		this.own.uFront.value = this.front ? 1 : 0;
		this.lane(frame);
		if (!this.front) this.draw(renderer, frame, null);
	}

	/** What the weather makes of the clouds, and where they let light through. */
	make(renderer: WebGLRenderer, air: Air, altitude: number): Field {
		const f = fieldOf(air, this.field);
		cloud.uSlab.value.set(f.base, f.top, f.cover, f.broad);
		cloud.uStuff.value.set(f.soft, f.dense, f.bite, 0.012);
		cloud.uCell.value = f.cell;
		// Once the sun is gone no edge is lit any more, and one sees how thin it is.
		f.skin += 130 * Math.min(Math.max((-1 - altitude) / 4, 0), 1);
		cloud.uSkin.value = f.skin;
		cloud.uRain.value = Math.min(Math.max((air.rain - 0.2) / 0.8, 0), 1);
		this.light.update(renderer, f);
		this.veil.set(air, altitude);
		return f;
	}

	/** Leaves the way open from a high camera to the place it looks at. */
	private lane({ camera, look }: Frame): void {
		const { x, y, z } = camera.position;
		const fall = Math.max(y - look.y, Math.hypot(look.x - x, look.z - z) * 0.5, 1);
		cloud.uLane.value.set(x, z, (look.x - x) / fall, (look.z - z) / fall);
		cloud.uLaneHigh.value = this.front ? y : 0;
	}

	private drift({ time, dt, air }: Frame): void {
		const { value } = cloud.uDrift;
		const pace = speed(air.wind);
		const [x, z] = air.windTo;
		// In step with the last frame the clouds move on; after a jump they are where time puts them.
		const next = dt > 0 && Math.abs(time - this.last - dt) < 0.02;
		if (next) this.moved.set(x, z).multiplyScalar(pace * dt);
		else value.set(x, z).multiplyScalar(pace * time);
		if (next) value.add(this.moved);
		value.x %= SPAN;
		value.y %= SPAN;
		if (!next) this.moved.set(0, 0);
		this.own.uKeep.value = next ? 0.86 : 0;
		cloud.uRise.value = (CLIMB * time) % (CURL * 5);
		this.veil.drift(time);
		this.last = time;
	}

	draw(renderer: WebGLRenderer, frame: Frame, depth: Texture | null): void {
		const { own, kept } = this;
		const { camera } = frame;
		const live = own.uKeep.value > 0;
		own.uDepth.value = depth;
		own.uShift.value.set(this.moved.x, 0, this.moved.y);
		own.uWas.value.copy(this.was);
		const before = renderer.getRenderTarget();
		// A single picture has none before it to be smoothed with, so it is made of four.
		this.was.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		for (let round = 0; round < (live ? 1 : STILL); round++) {
			own.uRound.value = live ? Math.floor(frame.time * 60) % 64 : round;
			if (!live) {
				own.uKeep.value = round / (round + 1);
				own.uShift.value.set(0, 0, 0);
				own.uWas.value.copy(this.was);
			}
			own.uOld.value = kept[0].texture;
			renderer.setRenderTarget(this.raw);
			this.look.render(renderer);
			renderer.setRenderTarget(kept[1]);
			this.smooth.render(renderer);
			kept.reverse();
		}
		renderer.setRenderTarget(before);
		sky.uCloudView.value = kept[0].texture;
	}

	/** The weather is switched off: no clouds and no shadow of them. */
	hide(): void {
		this.front = false;
		this.last = NaN;
		sky.uCloudView.value = null;
		shared.uCloudDark.value = 0;
	}

	dispose(): void {
		for (const it of [this.shadow, this.light, this.veil]) it.dispose();
		for (const target of [this.raw, ...this.kept]) target.dispose();
		cloud.uCloudBlock.value?.dispose();
		cloud.uCloudMap.value?.dispose();
		for (const quad of [this.look, this.smooth]) {
			quad.material.dispose();
			quad.dispose();
		}
	}
}
