// Rings on the water and the drops that made them. The water's own shader knows nothing of either:
// a ring is a flat sheet just above it that shows, on every slope of its small waves, the part of
// the sky or of the dark bank that slope would mirror; drops are thrown by the graphics card from
// where and when alone. Two draw calls for all of it.
import {
	BufferAttribute,
	DynamicDrawUsage,
	Group,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	ShaderMaterial
} from 'three';
import type { Frame } from '../../../part';
import { SKY_GLSL } from '../../../sky/skymap';
import { sky } from '../../../sky/uniforms';
import { shared } from '../../../surface';
import { LOOP } from '../ways/track';
import { firstSince, LIFE, PER_SPLASH, type Splashes } from './splashes';

const RINGS = 96;
const THROWS = 40;
const DROPS = 42;
/** Metres up to which a ring and a throw are worth drawing. */
const FAR = 130;

const RING_VERTEX = /* glsl */ `
attribute vec4 aRing;
attribute vec2 aMore;
uniform float uLevel;
varying vec2 vOff;
varying vec3 vAt;
varying vec2 vRing;
void main() {
	float age = aRing.w;
	float reach = 0.25 + aMore.x * 0.5 + age * 0.62;
	vOff = position.xz * reach;
	vRing = vec2(age, aMore.x);
	vAt = vec3(aRing.x + vOff.x, uLevel + 0.012, aRing.y + vOff.y);
	gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
	// A hair nearer than the water, whatever the distance.
	gl_Position.z -= 0.00004 * gl_Position.w;
}`;

const RING_FRAGMENT = /* glsl */ `
uniform vec3 uLand;
${SKY_GLSL}
varying vec2 vOff;
varying vec3 vAt;
varying vec2 vRing;
void main() {
	float r = length(vOff), age = vRing.x, size = vRing.y;
	// A train of waves that spreads and runs out: long ones ahead, short ones behind.
	float front = 0.08 + size * 0.22 + age * 0.4;
	float back = front * 0.32 * smoothstep(0.0, 1.6, age);
	float inside = smoothstep(back - 0.08, back + 0.1, r) * smoothstep(front + 0.14, front - 0.06, r);
	float k = 46.0 / (1.0 + age * 0.35);
	float wave = cos((r - front) * k);
	float high = (0.06 + 0.24 * size) * inside * exp(-age * 0.5) * (1.0 - smoothstep(${LIFE}.0 - 2.0, ${LIFE}.0, age));
	high *= 1.0 / (1.0 + r * 1.4);
	float pixel = fwidth(r);
	high *= smoothstep(0.09, 0.03, pixel);
	if (high < 0.002) discard;
	vec3 normal = normalize(vec3(-vOff.x / max(r, 0.02) * wave * high * 2.4, 1.0, -vOff.y / max(r, 0.02) * wave * high * 2.4));
	vec3 way = normalize(vAt - cameraPosition);
	vec3 seen = reflect(way, normal);
	float lift = seen.y + way.y;
	float glance = 0.02 + 0.98 * pow(1.0 - max(dot(-way, normal), 0.0), 5.0);
	vec3 light = skyAt(normalize(vec3(seen.x, abs(seen.y) + 0.02, seen.z)), 0.7);
	// A slope towards the viewer shows higher sky, one away from him the dark of the bank.
	light *= mix(0.12, 1.0, smoothstep(-0.03, 0.05, lift));
	float show = smoothstep(0.004, 0.1, abs(lift)) * (0.12 + 0.88 * glance);
	gl_FragColor = vec4(light, clamp(show, 0.0, 0.85));
}`;

const DROP_VERTEX = /* glsl */ `
attribute vec4 aRing;
attribute vec2 aMore;
attribute vec4 aDrop;
uniform float uLevel, uHigh;
varying vec2 vSide;
varying float vShow;
void main() {
	float age = aRing.w - aDrop.w * 0.09, spray = aMore.x;
	float turn = aDrop.x * 6.2831853 + aMore.y;
	// Most of it goes the way the bird went, some to every side.
	vec2 out_ = vec2(cos(turn), sin(turn)) * (0.3 + 0.9 * aDrop.y) + vec2(sin(aMore.y), -cos(aMore.y)) * 0.7 * aDrop.z;
	vec3 speed = vec3(out_.x, 1.0 + 1.5 * aDrop.z, out_.y) * (0.5 + 1.25 * sqrt(spray));
	vec3 at = vec3(aRing.x, uLevel, aRing.y) + vec3(out_.x, 0.0, out_.y) * 0.1;
	at += speed * age - vec3(0.0, 4.905 * age * age, 0.0);
	vec3 now = speed - vec3(0.0, 9.81 * age, 0.0);
	float away = distance(at, cameraPosition);
	float pixel = away * 2.0 / (projectionMatrix[1][1] * uHigh);
	float size = (0.0022 + 0.007 * aDrop.y * aDrop.y * aDrop.z) * (0.6 + 0.5 * spray);
	float wide = max(size, pixel * 0.55);
	vShow = min(size * size / (wide * wide) * 1.4, 1.0) * step(0.0, age) * step(uLevel - 0.01, at.y) * step(aDrop.z * 0.98, spray * 1.6 + 0.12);
	vec3 along = normalize(now + vec3(0.0, 0.001, 0.0));
	vec3 across = normalize(cross(along, at - cameraPosition));
	// Drawn out by its speed, as an eye or a shutter sees it.
	at += across * position.x * wide + along * position.z * (wide + length(now) * 0.006);
	vSide = position.xz;
	gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
	if (vShow <= 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const DROP_FRAGMENT = /* glsl */ `
uniform vec3 uLand, uFill;
varying vec2 vSide;
varying float vShow;
void main() {
	float show = vShow * smoothstep(1.0, 0.3, length(vSide));
	if (show < 0.004) discard;
	gl_FragColor = vec4(uLand * 0.75 + uFill * 0.5, show * 0.8);
}`;

const quad = () =>
	new BufferAttribute(new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1]), 3);

type Sheet = {
	mesh: Mesh;
	ring: InstancedBufferAttribute;
	more: InstancedBufferAttribute;
	n: number;
};

function sheet(places: number, vertexShader: string, fragmentShader: string, level: number): Sheet {
	const geometry = new InstancedBufferGeometry();
	geometry.setAttribute('position', quad());
	geometry.setIndex([0, 1, 2, 0, 2, 3]);
	const ring = new InstancedBufferAttribute(new Float32Array(places * 4), 4);
	const more = new InstancedBufferAttribute(new Float32Array(places * 2), 2);
	ring.setUsage(DynamicDrawUsage);
	more.setUsage(DynamicDrawUsage);
	geometry.setAttribute('aRing', ring);
	geometry.setAttribute('aMore', more);
	const material = new ShaderMaterial({
		uniforms: { ...sky, uLevel: { value: level }, uHigh: { value: 1080 }, uTime: shared.uTime },
		...{ vertexShader, fragmentShader },
		...{ transparent: true, depthWrite: false }
	});
	const mesh = new Mesh(geometry, material);
	mesh.frustumCulled = false;
	mesh.visible = false;
	return { mesh, ring, more, n: 0 };
}

export class Spray {
	readonly object = new Group();
	private readonly rings: Sheet;
	private readonly drops: Sheet;

	constructor(
		private readonly splashes: Splashes,
		level: number
	) {
		this.rings = sheet(RINGS, RING_VERTEX, RING_FRAGMENT, level);
		this.drops = sheet(THROWS * DROPS, DROP_VERTEX, DROP_FRAGMENT, level);
		const seed = new Float32Array(THROWS * DROPS * 4);
		for (let i = 0; i < seed.length; i++)
			seed[i] = Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1;
		const { geometry } = this.drops.mesh;
		geometry.setAttribute('aDrop', new InstancedBufferAttribute(seed, 4));
		// After the water, which is drawn first of all that is mixed in.
		this.rings.mesh.renderOrder = 0;
		this.drops.mesh.renderOrder = 1;
		this.object.add(this.rings.mesh, this.drops.mesh);
	}

	private put(
		s: Sheet,
		most: number,
		x: number,
		z: number,
		age: number,
		a: number,
		b: number
	): void {
		if (s.n >= most) return;
		const i = s.n++;
		s.ring.setXYZW(i, x, z, 0, age);
		s.more.setXY(i, a, b);
	}

	update({ camera, time }: Frame, high: number): void {
		const { rings, drops } = this;
		const { at, count } = this.splashes;
		rings.n = drops.n = 0;
		const now = time - Math.floor(time / LOOP) * LOOP;
		const { x: ex, z: ez } = camera.position;
		let i = firstSince(this.splashes, time);
		for (let n = 0; n < count; n++, i = (i + 1) % count) {
			const k = i * PER_SPLASH;
			let age = now - at[k]!;
			if (age < 0) age += LOOP;
			if (age > LIFE) break;
			const [x, z] = [at[k + 1]!, at[k + 2]!];
			if (Math.hypot(x - ex, z - ez) > FAR) continue;
			this.put(rings, RINGS, x, z, age, at[k + 3]!, 0);
			const spray = at[k + 4]!;
			if (spray <= 0.03 || age > 1.3 || drops.n + DROPS > THROWS * DROPS) continue;
			for (let d = 0; d < DROPS; d++) this.put(drops, THROWS * DROPS, x, z, age, spray, at[k + 5]!);
		}
		for (const s of [rings, drops]) {
			s.mesh.visible = s.n > 0;
			if (!s.n) continue;
			(s.mesh.geometry as InstancedBufferGeometry).instanceCount = s.n;
			for (const a of [s.ring, s.more]) {
				a.clearUpdateRanges();
				a.addUpdateRange(0, s.n * a.itemSize);
				a.needsUpdate = true;
			}
		}
		(drops.mesh.material as ShaderMaterial).uniforms.uHigh!.value = high;
	}

	dispose(): void {
		for (const { mesh } of [this.rings, this.drops]) {
			mesh.geometry.dispose();
			(mesh.material as ShaderMaterial).dispose();
		}
	}
}
