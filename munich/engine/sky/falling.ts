// Rain and snow around the camera: three boxes of drops, one in the other, that the camera
// carries along while the drops fall through them. A drop's place depends only on the time, so a
// film sees the same rain twice.
import {
	BufferAttribute,
	DoubleSide,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	Scene,
	ShaderMaterial,
	type Texture,
	Vector3,
	type WebGLRenderer
} from 'three';
import type { Frame } from '../part';
import { glimpsed } from '../render/gather/movers';
import { DRY, dry } from '../yards/gate/dry';
import { ROOFED, roofs } from './roofs';
import { sky, view } from './uniforms';

const DROPS = 15000;
/** Three boxes, each with its share of the drops: the near one is dense, the wide one is a veil. */
const NEAR = 8;
const HALF = 20;
const WIDE = 52;
/** Metres a second a drop and a flake fall. */
const RAIN = 8.6;
const SNOW = 1.25;

const VERTEX = /* glsl */ `
attribute vec4 seed;
uniform vec3 uEye, uFall, uNearAt, uHalfAt, uWideAt;
uniform float uSnowing, uClock;
uniform vec2 uScreen;
varying vec2 vSide;
varying float vShow, vAway;
${DRY}
${ROOFED}
void main() {
	bool near = seed.w < 0.3, half_ = seed.w < 0.64;
	float box = near ? ${NEAR}.0 : half_ ? ${HALF}.0 : ${WIDE}.0;
	float own = fract(seed.w * 57.0);
	vec3 at = seed.xyz * box + (near ? uNearAt : half_ ? uHalfAt : uWideAt);
	vec3 off = mod(at - uEye + box * 0.5, box) - box * 0.5;
	if (uSnowing > 0.5) {
		float turn = uClock * (0.5 + own) + own * 40.0;
		off += vec3(sin(turn), 0.25 * sin(turn * 1.7), cos(turn * 0.8)) * (0.12 + 0.2 * own);
	}
	float away = length(off);
	vec3 along = normalize(uFall);
	vec3 across = normalize(cross(along, off));
	// A drop is thinner than a pixel a few steps away: keep the pixel and take its strength.
	float pixel = away * 2.0 / (projectionMatrix[1][1] * uScreen.y);
	float wide, tall;
	if (uSnowing > 0.5) {
		float size = 0.007 + 0.013 * own * own;
		wide = tall = max(size, pixel * 0.9);
		vShow = min(size * size / (wide * wide) * 1.6, 1.0);
		across = normalize(cross(vec3(0.0, 1.0, 0.0), off));
		along = normalize(cross(off, across));
	} else {
		// Half a drop's width, and half of how far it falls while a shutter is open for a sixtieth.
		float size = 0.0006 + 0.0008 * own;
		wide = max(size, pixel * 0.6);
		tall = 0.045 + 0.05 * own;
		vShow = min(size / wide * 1.9, 1.0) * 0.42;
	}
	off += across * position.x * wide + along * position.y * tall;
	vShow *= smoothstep(uSnowing > 0.5 ? 0.35 : 0.7, uSnowing > 0.5 ? 1.4 : 2.6, away) * (1.0 - smoothstep(box * 0.36, box * 0.5, away));
	// None in a gateway, where a house stands over the eye.
	vShow *= outOfDoors(uEye + off);
	// None in a tram or a bus whose room is drawn.
	if (vShow > 0.0) vShow *= outOfCars(uEye + off);
	vSide = position.xy;
	vAway = away;
	gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * off, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vSide;
varying float vShow, vAway;
uniform highp sampler2D uDepth;
uniform vec2 uScreen, uFar;
uniform float uSnowing;
uniform vec3 uGrey, uLand, uFill;
void main() {
	float deep = texture2D(uDepth, gl_FragCoord.xy / uScreen).r;
	float there = uFar.x * uFar.y / (uFar.y - deep * (uFar.y - uFar.x));
	float here = 1.0 / gl_FragCoord.w;
	float shape = uSnowing > 0.5 ? smoothstep(1.0, 0.2, length(vSide))
		: (1.0 - vSide.x * vSide.x) * (1.0 - vSide.y * vSide.y);
	float show = vShow * shape * smoothstep(0.0, 0.4, there - here);
	if (show < 0.004) discard;
	// A drop shows the whole sky upside down, whatever stands behind it; a flake is lit like snow.
	vec3 light = uSnowing > 0.5 ? uLand * 1.25 + uFill * 0.1 : uGrey * 1.25 + uFill * 0.4 + 0.012;
	gl_FragColor = vec4(light, show);
}`;

export class Falling {
	readonly drops = DROPS;
	private scene = new Scene();
	private geometry = new InstancedBufferGeometry();
	private material = new ShaderMaterial({
		uniforms: {
			...sky,
			...view,
			...dry,
			...roofs,
			uDepth: { value: null as Texture | null },
			uFall: { value: new Vector3(0, -1, 0) },
			uNearAt: { value: new Vector3() },
			uHalfAt: { value: new Vector3() },
			uWideAt: { value: new Vector3() },
			uSnowing: { value: 0 }
		},
		vertexShader: VERTEX,
		fragmentShader: FRAGMENT,
		transparent: true,
		side: DoubleSide,
		depthTest: false,
		depthWrite: false
	});

	constructor() {
		const { geometry } = this;
		glimpsed.add(this.material);
		const corners = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
		geometry.setAttribute('position', new BufferAttribute(corners, 3));
		geometry.setIndex([0, 1, 2, 0, 2, 3]);
		const seed = new Float32Array(DROPS * 4);
		const rand = (n: number) => {
			const v = Math.sin(n * 12.9898) * 43758.5453;
			return v - Math.floor(v);
		};
		for (let i = 0; i < seed.length; i++) seed[i] = rand(i + 1);
		geometry.setAttribute('seed', new InstancedBufferAttribute(seed, 4));
		const mesh = new Mesh(geometry, this.material);
		mesh.frustumCulled = false;
		this.scene.add(mesh);
		this.scene.matrixWorldAutoUpdate = false;
	}

	draw(renderer: WebGLRenderer, { air, time, camera }: Frame, depth: Texture): void {
		const much = Math.max(air.rain, air.snowfall);
		if (much < 0.01) return;
		const snowing = air.snowfall > air.rain;
		const u = this.material.uniforms;
		const fall = u.uFall!.value as Vector3;
		// Between houses the wind is a third of what it is over the roofs.
		const push = air.wind * (snowing ? 0.5 : 0.32);
		fall.set(air.windTo[0] * push, snowing ? -SNOW : -RAIN, air.windTo[1] * push);
		this.move(u.uNearAt!.value, fall, time, NEAR);
		this.move(u.uHalfAt!.value, fall, time, HALF);
		this.move(u.uWideAt!.value, fall, time, WIDE);
		u.uSnowing!.value = snowing ? 1 : 0;
		u.uDepth!.value = depth;
		this.geometry.instanceCount = Math.ceil(DROPS * Math.min(much, 1));
		const clear = renderer.autoClear;
		renderer.autoClear = false;
		renderer.render(this.scene, camera);
		renderer.autoClear = clear;
	}

	/** How far the box has moved, within one box, so that hours of rain stay exact. */
	private move(out: Vector3, fall: Vector3, time: number, box: number): void {
		out.set((fall.x * time) % box, (fall.y * time) % box, (fall.z * time) % box);
	}

	dispose(): void {
		this.geometry.dispose();
		this.material.dispose();
	}
}
