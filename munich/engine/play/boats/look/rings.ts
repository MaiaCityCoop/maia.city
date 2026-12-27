// Rings on the water where a blade went in or came out and where drops fell. They lie as a thin
// sheet over the lake and only change what it mirrors: a crest that leans away shows a higher,
// brighter piece of sky, one that leans to the eye shows the deep. How old a ring is says
// everything about it, so a second of a film always finds the same rings.
import {
	CustomBlending,
	DynamicDrawUsage,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	MeshStandardMaterial,
	OneFactor,
	OneMinusSrcAlphaFactor,
	PlaneGeometry
} from 'three';
import { LEVEL } from '../../../lake/place';

const MOST = 160;

const VERTEX = /* glsl */ `
attribute vec4 aRing;
attribute float aWave;
varying vec2 vOut;
varying vec3 vRing;`;

/** The ring's slope at a distance: a packet of crests that runs outward and dies away. */
const SLOPE = /* glsl */ `
varying vec2 vOut;
varying vec3 vRing;
vec2 ringSlope(vec2 at) {
	float r = length(at), age = vRing.x, wave = vRing.z;
	// Short waves of this size all run about as fast; the packet lengthens on its way.
	float front = 0.03 + (0.24 + 1.1 * wave) * age;
	float behind = front - r;
	float wide = wave * (1.1 + 2.2 * age);
	float packet = exp(-pow((behind - wide) / wide, 2.0)) * smoothstep(0.0, wave * 0.6, r);
	float high = vRing.y * exp(-age * 1.5) / (1.0 + r * 2.2);
	return at / max(r, 1e-3) * cos(behind * 6.2831853 / (wave * (0.8 + 0.5 * age))) * packet * high;
}`;

const LIGHT = /* glsl */ `
#ifdef ENVMAP_TYPE_CUBE_UV
	vec2 ringLean = ringSlope(vOut);
	vec3 ringCalm = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
	vec3 ringUp = normalize((viewMatrix * vec4(-ringLean.x, 1.0, -ringLean.y, 0.0)).xyz);
	vec3 ringEye = normalize(vViewPosition);
	float calmF = 0.02 + 0.98 * pow(1.0 - saturate(dot(ringCalm, ringEye)), 5.0);
	float ringF = 0.02 + 0.98 * pow(1.0 - saturate(dot(ringUp, ringEye)), 5.0);
	vec3 calm = getIBLRadiance(ringEye, ringCalm, 0.12) * calmF;
	vec3 bent = getIBLRadiance(ringEye, ringUp, 0.12) * ringF;
	float before = dot(calm, vec3(0.3, 0.6, 0.1)), after_ = dot(bent, vec3(0.3, 0.6, 0.1));
	vec3 more = max(bent - calm, 0.0);
	float less = clamp((before - after_) / max(before, 1e-4), 0.0, 0.8);
	gl_FragColor = vec4(more, less);
#else
	discard;
#endif`;

export class Rings {
	readonly mesh: Mesh<InstancedBufferGeometry, MeshStandardMaterial>;
	private readonly rings = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
	private readonly waves = new InstancedBufferAttribute(new Float32Array(MOST), 1);
	private used = 0;

	constructor() {
		const plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
		const geometry = new InstancedBufferGeometry();
		geometry.index = plane.index;
		geometry.setAttribute('position', plane.attributes.position!);
		geometry.setAttribute('normal', plane.attributes.normal!);
		for (const a of [this.rings, this.waves]) a.setUsage(DynamicDrawUsage);
		geometry.setAttribute('aRing', this.rings);
		geometry.setAttribute('aWave', this.waves);
		const material = new MeshStandardMaterial({ roughness: 0.1, transparent: true });
		material.depthWrite = false;
		material.blending = CustomBlending;
		material.blendSrc = OneFactor;
		material.blendDst = OneMinusSrcAlphaFactor;
		material.onBeforeCompile = (shader) => {
			shader.vertexShader = shader.vertexShader
				.replace('#include <common>', `#include <common>${VERTEX}`)
				.replace(
					'#include <begin_vertex>',
					`float ringFar = 0.1 + (0.3 + 1.3 * aWave) * aRing.z;
					vOut = position.xz * ringFar;
					vRing = vec3(aRing.z, aRing.w, aWave);
					vec3 transformed = vec3(aRing.x + vOut.x, position.y, aRing.y + vOut.y);`
				);
			shader.fragmentShader = shader.fragmentShader
				.replace('#include <common>', `#include <common>${SLOPE}`)
				.replace('#include <opaque_fragment>', `#include <opaque_fragment>${LIGHT}`);
		};
		material.customProgramCacheKey = () => 'boat-rings';
		this.mesh = new Mesh(geometry, material);
		this.mesh.frustumCulled = false;
		this.mesh.position.y = LEVEL + 0.005;
		this.mesh.renderOrder = 0;
		this.mesh.name = 'rings';
	}

	/** A ring `age` seconds old: how steep it began, and metres from crest to crest. */
	put(x: number, z: number, age: number, steep: number, wave: number): void {
		if (age < 0 || age > 3 || steep <= 0 || this.used >= MOST) return;
		const i = this.used++;
		this.rings.setXYZW(i, x, z, age, steep);
		this.waves.setX(i, wave);
	}

	/** Everything a ride has left on the water. */
	trail(list: Float64Array, time: number): void {
		for (let i = 0; i < list.length; i += 5)
			this.put(list[i]!, list[i + 1]!, time - list[i + 2]!, list[i + 3]!, list[i + 4]!);
	}

	done(): void {
		this.mesh.geometry.instanceCount = this.used;
		this.mesh.visible = this.used > 0;
		this.rings.needsUpdate = this.waves.needsUpdate = true;
		this.used = 0;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
	}
}
