// Breath one sees in the cold: each time somebody breathes out a small cloud leaves the mouth, slows
// down, grows, goes with the wind and is gone after two seconds.
import {
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	type Matrix4,
	Mesh,
	PlaneGeometry,
	ShaderMaterial,
	Vector2,
	Vector3,
	Vector4
} from 'three';

const PUFFS = 6;
/** Seconds between two breaths, at rest and out of breath, and those a cloud lasts. */
const CALM = 4.1;
const FAST = 1.7;
const LASTS = 2.1;

const VERTEX = /* glsl */ `
attribute float which;
uniform vec4 uPuff[${PUFFS}];
uniform vec4 uWay[${PUFFS}];
uniform vec2 uWind;
varying vec2 vAt;
varying float vAge, vWhich;
void main() {
	vec4 puff = uPuff[int(which)], way = uWay[int(which)];
	float age = puff.w;
	vAt = position.xy * 2.0;
	vAge = age / ${LASTS.toFixed(1)};
	vWhich = which + way.w;
	// It shoots out, is stopped by the air within a hand's breadth, and rises a little.
	vec3 at = puff.xyz + way.xyz * 0.3 * (1.0 - exp(-age * 3.2));
	at.y += 0.05 * age * age * 0.5;
	at.xz += uWind * age * age * 0.07;
	vec4 seen = viewMatrix * vec4(at, 1.0);
	seen.xy += position.xy * 2.0 * (0.035 + 0.2 * (1.0 - exp(-age * 1.6)));
	gl_Position = age < 0.0 || age > ${LASTS.toFixed(1)} ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * seen;
}`;
const FRAGMENT = /* glsl */ `
uniform vec3 uLight;
uniform float uCold;
varying vec2 vAt;
varying float vAge, vWhich;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
	float r = length(vAt);
	vec2 p = vAt * 2.1 + vWhich * 17.3 + vAge * vec2(0.8, -1.1);
	float curl = 0.6 * noise(p) + 0.3 * noise(p * 2.3 + 4.0) + 0.15 * noise(p * 5.1);
	// Curls may reach out, but never to the edge of the card they are painted on.
	float body = smoothstep(1.0, 0.1, r + (curl - 0.5) * 0.9) * smoothstep(1.0, 0.7, r);
	float fades = smoothstep(0.0, 0.1, vAge) * pow(1.0 - vAge, 1.6);
	gl_FragColor = vec4(uLight, body * fades * uCold * 0.21 * (0.5 + curl));
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

const mouth = new Vector3();
const way = new Vector3();

export class Breath {
	readonly mesh: Mesh;
	private readonly puffs = Array.from({ length: PUFFS }, () => new Vector4(0, 0, 0, 99));
	private readonly ways = Array.from({ length: PUFFS }, () => new Vector4());
	private readonly wind = new Vector2();
	private readonly light = new Vector3();
	private readonly cold = { value: 0 };
	/** Where in a breath one is, 0 to 1; how much air one is short of; how many clouds there were. */
	private phase = 0;
	private short = 0;
	private count = 0;

	constructor() {
		const flat = new PlaneGeometry(1, 1);
		const g = new InstancedBufferGeometry();
		g.index = flat.index;
		g.setAttribute('position', flat.attributes.position!);
		g.setAttribute(
			'which',
			new InstancedBufferAttribute(
				Float32Array.from({ length: PUFFS }, (_, i) => i),
				1
			)
		);
		g.instanceCount = PUFFS;
		const material = new ShaderMaterial({
			vertexShader: VERTEX,
			fragmentShader: FRAGMENT,
			uniforms: {
				uPuff: { value: this.puffs },
				uWay: { value: this.ways },
				uWind: { value: this.wind },
				uLight: { value: this.light },
				uCold: this.cold
			},
			transparent: true,
			depthWrite: false
		});
		this.mesh = new Mesh(g, material);
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 7;
		this.mesh.visible = false;
	}

	/** `head` is the matrix of the head in the city, `speed` how fast one runs. */
	update(
		cold: number,
		head: Matrix4,
		speed: number,
		wind: Vector2,
		bright: number,
		dt: number
	): void {
		this.short +=
			(Math.min(speed / 5, 1) - this.short) * (1 - Math.exp(-dt / (speed > 2 ? 6 : 20)));
		const before = this.phase;
		this.phase += dt / (CALM + (FAST - CALM) * this.short);
		for (const p of this.puffs) p.w += dt;
		this.cold.value = cold;
		this.wind.copy(wind);
		// Lit by the whole sky: a cloud of drops has no dark side.
		this.light.setScalar(bright);
		if (cold > 0.02) this.out(before, head);
		this.phase %= 1;
		this.mesh.visible = cold > 0.02 && this.puffs.some((p) => p.w < LASTS);
	}

	/** Two clouds with each breath out, one close behind the other. */
	private out(before: number, head: Matrix4): void {
		for (const at of [0.5, 0.62]) {
			if (before >= at || this.phase < at) continue;
			mouth.set(0, 1.605, -0.115).applyMatrix4(head);
			way.set(0, -0.1, -1).transformDirection(head);
			const i = this.count++ % PUFFS;
			this.puffs[i]!.set(mouth.x, mouth.y, mouth.z, 0);
			this.ways[i]!.set(way.x, way.y, way.z, (this.count * 0.37) % 7);
		}
	}
}
