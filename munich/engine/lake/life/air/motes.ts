// What hangs in the air over the bank on a summer evening: midges dancing in columns over the
// shallow water, bright against the low sun, and the down of willows and poplars that drifts by.
// One draw call; the graphics card moves every speck from its number and the time alone.
import {
	BufferAttribute,
	DoubleSide,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	ShaderMaterial,
	Vector3,
	Vector4
} from 'three';
import { chance } from '../../../people/random';
import type { Frame } from '../../../part';
import { sky } from '../../../sky/uniforms';
import { shared } from '../../../surface';

/** Columns of midges near the viewer, midges in each, and specks of down. */
const SWARMS = 8;
const EACH = 110;
const DOWN = 260;
/** Metres of the box of air that the down fills around the viewer. */
const BOX = 26;
/** Metres from which on a column can no longer be seen. */
const FAR = 42;

const VERTEX = /* glsl */ `
attribute vec4 seed;
uniform vec4 uSwarm[${SWARMS}];
uniform float uTime, uHigh, uMidges, uDown;
uniform vec2 uWind;
uniform vec3 uSunDir;
varying vec2 vSide;
varying float vShow, vGlow, vSoft;
vec3 dance(vec4 own, float t) {
	// Up slowly, down in a dart, never far from the middle of the column.
	float a = t * (1.6 + 2.2 * own.x) + own.y * 40.0;
	float b = t * (2.3 + 1.7 * own.z) + own.x * 70.0;
	return vec3(sin(a) + 0.5 * sin(b * 2.1), 0.8 * sin(a * 0.7 + own.w * 30.0) + 0.5 * sin(b * 1.3), cos(b) + 0.5 * sin(a * 1.7));
}
void main() {
	bool midge = gl_InstanceID < ${SWARMS * EACH};
	vec3 at;
	float size, fade;
	vec3 streak = vec3(0.0);
	if (midge) {
		vec4 swarm = uSwarm[gl_InstanceID / ${EACH}];
		vec3 wide = vec3(0.42, 0.75, 0.42) * (0.35 + 0.9 * seed.w) * (0.7 + 0.6 * swarm.w);
		vec3 off = (seed.xyz - 0.5) * vec3(0.7, 1.5, 0.7) + dance(seed, uTime) * wide * 0.55;
		at = swarm.xyz + off;
		streak = (dance(seed, uTime + 0.008) - dance(seed, uTime)) * wide * 0.55;
		size = 0.0016 + 0.0012 * seed.x;
		fade = step(0.0, swarm.w) * uMidges;
		vSoft = 0.0;
	} else {
		float slow = uTime * (0.7 + 0.5 * seed.w);
		vec3 drift = vec3(uWind.x * 0.35, -0.05 - 0.05 * seed.w, uWind.y * 0.35) * uTime;
		drift += vec3(sin(slow + seed.x * 40.0), 0.5 * sin(slow * 0.8 + seed.y * 30.0), cos(slow * 0.9 + seed.z * 50.0)) * 0.35;
		vec3 box = vec3(${BOX}.0, 9.0, ${BOX}.0);
		at = cameraPosition + mod(seed.xyz * box + drift - cameraPosition, box) - box * vec3(0.5, 0.35, 0.5);
		size = 0.004 + 0.006 * seed.w * seed.w;
		fade = uDown * step(fract(seed.w * 91.0), uDown);
		vSoft = 1.0;
	}
	vec3 way = at - cameraPosition;
	float away = length(way);
	float pixel = away * 2.0 / (projectionMatrix[1][1] * uHigh);
	// Down is soft: spread over more than one pixel, or it shows as a little square.
	float wide = max(size, pixel * (midge ? 0.6 : 1.3));
	vShow = min(size * size / (wide * wide) * (midge ? 2.2 : 1.5), 1.0) * fade * smoothstep(0.35, 1.1, away)
		* (1.0 - smoothstep(midge ? ${FAR - 14}.0 : ${BOX / 2 - 4}.0, midge ? ${FAR}.0 : ${BOX / 2}.0, away));
	// Wings and down light up with the sun behind them.
	float toSun = max(dot(way / away, uSunDir), 0.0);
	vGlow = 0.08 + 2.6 * pow(toSun, 6.0) + 7.0 * pow(toSun, 60.0);
	vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
	vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
	at += right * position.x * wide + up * position.z * wide + streak * position.z;
	vSide = position.xz;
	gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
	if (vShow < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uLow, uLand, uFill;
varying vec2 vSide;
varying float vShow, vGlow, vSoft;
void main() {
	float r = length(vSide);
	float show = vShow * smoothstep(1.0, mix(0.5, 0.0, vSoft), r) * mix(0.9, 0.55, vSoft);
	if (show < 0.004) discard;
	// Dark specks by themselves; the down is white.
	vec3 light = uLow * vGlow * mix(0.32, 0.16, vSoft) + mix(uFill * 0.06, uLand * 0.4 + uFill * 0.2, vSoft);
	gl_FragColor = vec4(light, show);
}`;

/** Where columns may stand: x, metres over the water, z. */
export type Perch = readonly [number, number, number];

export class Motes {
	readonly object: Mesh;
	private readonly swarms = Array.from({ length: SWARMS }, () => new Vector4(0, 0, 0, -1));
	private readonly material: ShaderMaterial;
	private readonly near = new Float32Array(SWARMS);
	private readonly at = new Vector3();

	constructor(
		private readonly perches: readonly Perch[],
		private readonly level: number
	) {
		const geometry = new InstancedBufferGeometry();
		const corners = new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1]);
		geometry.setAttribute('position', new BufferAttribute(corners, 3));
		geometry.setIndex([0, 1, 2, 0, 2, 3]);
		const count = SWARMS * EACH + DOWN;
		const seed = new Float32Array(count * 4);
		for (let i = 0; i < seed.length; i++) seed[i] = chance(i, 5);
		geometry.setAttribute('seed', new InstancedBufferAttribute(seed, 4));
		geometry.instanceCount = count;
		this.material = new ShaderMaterial({
			uniforms: {
				...{ ...sky, uTime: shared.uTime, uWind: shared.uWind, uSwarm: { value: this.swarms } },
				...{ uHigh: { value: 1080 }, uMidges: { value: 0 }, uDown: { value: 0 } }
			},
			...{ vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide },
			...{ transparent: true, depthWrite: false }
		});
		this.object = new Mesh(geometry, this.material);
		this.object.frustumCulled = false;
		this.object.renderOrder = 2;
	}

	update({ camera, air, sun, above }: Frame, high: number): void {
		const u = this.material.uniforms;
		const warm = air.season === 'summer' ? 1 : air.season === 'spring' ? 0.7 : 0;
		const dry = Math.max(1 - air.rain * 3, 0) * Math.max(1 - air.wind / 9, 0);
		// Midges dance while the sun is low; by night nobody sees them.
		const low = Math.min(Math.max((34 - sun.altitude) / 14, 0), 1);
		const day = Math.min(Math.max((sun.altitude + 5) / 5, 0), 1);
		u.uMidges!.value = warm * dry * low * day;
		u.uDown!.value = (air.season === 'summer' ? 0.55 : air.season === 'spring' ? 1 : 0) * dry * day;
		u.uHigh!.value = high;
		this.object.visible = above < 30 && u.uMidges!.value + u.uDown!.value > 0.01;
		if (this.object.visible) this.gather(camera.getWorldPosition(this.at));
	}

	/** The nearest columns; the rest of the shore's can wait. */
	private gather(eye: Vector3): void {
		const { swarms, near, perches, level } = this;
		near.fill(FAR);
		for (const s of swarms) s.w = -1;
		for (let i = 0; i < perches.length; i++) {
			const p = perches[i]!;
			const far = Math.hypot(p[0] - eye.x, p[2] - eye.z);
			let at = 0;
			for (let k = 1; k < SWARMS; k++) if (near[k]! > near[at]!) at = k;
			if (far >= near[at]!) continue;
			near[at] = far;
			swarms[at]!.set(p[0], level + p[1], p[2], chance(i, 9));
		}
	}

	dispose(): void {
		this.object.geometry.dispose();
		this.material.dispose();
	}
}

/** Every few steps along the bank one column, a little out over the water. */
export function perchesOn(
	shore: readonly (readonly [number, number])[],
	toBank: (x: number, z: number) => number
): Perch[] {
	const out: Perch[] = [];
	for (let i = 0; i < shore.length; i += 7) {
		if (chance(i, 31) > 0.55) continue;
		const [x, z] = shore[i]!;
		const [gx, gz] = [toBank(x + 1, z) - toBank(x - 1, z), toBank(x, z + 1) - toBank(x, z - 1)];
		const l = Math.hypot(gx, gz) || 1;
		const off = -0.8 - 2.4 * chance(i, 32);
		out.push([x + (gx / l) * off, 1.3 + 1.5 * chance(i, 33), z + (gz / l) * off]);
	}
	return out;
}
