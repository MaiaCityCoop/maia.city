// White water behind a pedal boat: the paddle wheel turns under the hull and pushes a boiling
// strip out astern, thick at the rudder, torn into lace and gone a few metres on. The foam stays
// where the lake holds it while the boat goes on, so its pattern is a matter of place and time.
import {
	DynamicDrawUsage,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	MeshStandardMaterial,
	PlaneGeometry
} from 'three';
import { LEVEL } from '../../../lake/place';
import { shared } from '../../../surface';
import { END } from '../model/pedalboat';

const MOST = 10;
/** Metres of strip behind the stern at full speed. */
const LONG = 3.8;

const VERTEX = /* glsl */ `
attribute vec4 aBoat;
attribute float aWork;
varying vec2 vStrip;
varying vec2 vPlace;
varying float vWork;`;

const FOAM = /* glsl */ `
uniform float uTime;
varying vec2 vStrip;
varying vec2 vPlace;
varying float vWork;
// Far from the middle of the city a hash of sines falls into rows; whole numbers do not.
float churnHash(vec2 p) {
	uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673u, 3812015801u);
	uint n = (q.x ^ q.y) * 1597334673u;
	return float((n ^ (n >> 15u)) & 0xffffffu) / 16777215.0;
}
float churnNoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(churnHash(i), churnHash(i + vec2(1.0, 0.0)), f.x),
		mix(churnHash(i + vec2(0.0, 1.0)), churnHash(i + 1.0), f.x), f.y);
}
/** How near a place is to the middle of a bubble, 0 in the middle; no two are of one size. */
float churnCell(vec2 p, float t) {
	vec2 i = floor(p), f = fract(p);
	float near = 9.0;
	for (int a = -1; a <= 1; a++)
		for (int b = -1; b <= 1; b++) {
			vec2 g = vec2(a, b), q = i + g;
			vec2 at = 0.5 + 0.36 * sin(t + 6.283 * vec2(churnHash(q), churnHash(q + vec2(17.0, 5.0))));
			near = min(near, length(g + at - f) / (0.55 + 0.75 * churnHash(q + vec2(31.0, 11.0))));
		}
	return near;
}
const mat2 churnTurn = mat2(0.8, 0.6, -0.6, 0.8);
vec2 churnBent(vec2 at, float size) {
	return vec2(churnNoise(at * size + uTime), churnNoise(at * size - uTime + 7.0));
}`;

const ALPHA = /* glsl */ `
	vec2 foamAt = vPlace;
	float foamAge = vStrip.y;
	float foamBig = churnNoise(foamAt * 2.3 + vec2(uTime * 0.2, 0.0)) * 0.6 + churnNoise(foamAt * 5.1 - vec2(0.0, uTime * 0.3)) * 0.4;
	float foamHalf = mix(0.3, 0.95, sqrt(foamAge));
	float foamEdge = 1.0 - smoothstep(0.35, 1.05, abs(vStrip.x) / foamHalf + 0.7 * (foamBig - 0.5));
	float foamThere = vWork * foamEdge * (1.0 - smoothstep(0.15, 1.0, foamAge + 0.35 * (foamBig - 0.5)));
	if (foamThere < 0.02) discard;
	vec2 bent = foamAt + 0.1 * churnBent(foamAt, 4.0) + 0.03 * churnBent(foamAt, 15.0);
	vec2 turned = churnTurn * foamAt;
	float field = churnNoise(foamAt * 3.1 + 5.0) * 0.5 + churnNoise(foamAt * 7.3 + 2.0 + uTime * 0.1) * 0.3 + churnNoise(foamAt * 17.0) * 0.2;
	// Islands of foam, eaten by holes: thick foam is closed, old foam is a few rags and bubbles.
	float body = smoothstep(0.0, 0.22, foamThere * 1.05 + field * 0.75 - 0.72);
	float old = 1.0 - foamThere * foamThere;
	float hole = 1.0 - smoothstep(0.5 - 0.2 * foamThere, 0.86 - 0.2 * foamThere, churnCell(bent * 6.5, uTime * 0.6) + 0.25 * (churnNoise(foamAt * 30.0) - 0.5));
	float small = 1.0 - smoothstep(0.4, 0.8, churnCell(bent * 17.0, uTime * 0.9) + 0.2 * (churnNoise(foamAt * 50.0) - 0.5));
	float white = body * (1.0 - hole * min(old * 1.15, 1.0)) * (1.0 - 0.55 * small * min(old + 0.1, 1.0));
	white *= 0.45 + 0.45 * churnNoise(turned * 19.0) + 0.3 * churnNoise(foamAt * 47.0);
	float bubble = (1.0 - smoothstep(0.16, 0.3, churnCell(turned * 34.0, uTime * 0.5))) * smoothstep(0.42, 0.62, field + foamThere * 0.3);
	white = max(white, 0.55 * bubble * sqrt(foamThere));
	float boil = exp(-foamAge * 6.0) * foamEdge * vWork;
	float froth = churnNoise(turned * 11.0 + uTime) * 0.45 + churnNoise(foamAt * 27.0) * 0.35 + churnNoise(turned * 61.0) * 0.2;
	white = max(white, boil * smoothstep(0.25, 0.7, froth));
	white = clamp(white, 0.0, 1.0) * (0.45 + 0.45 * foamThere);
	// Under the foam the water is milky with air.
	float milk = 0.4 * foamEdge * exp(-foamAge * 2.6) * vWork;
	float cover = white + milk * (1.0 - white);
	diffuseColor = vec4(mix(vec3(0.2, 0.26, 0.21), vec3(0.76, 0.79, 0.77), white / max(cover, 1e-3)), cover);`;

export class Churn {
	readonly mesh: Mesh<InstancedBufferGeometry, MeshStandardMaterial>;
	private readonly boats = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
	private readonly work = new InstancedBufferAttribute(new Float32Array(MOST), 1);
	private used = 0;

	constructor() {
		const plane = new PlaneGeometry(2, 1).rotateX(-Math.PI / 2);
		const geometry = new InstancedBufferGeometry();
		geometry.index = plane.index;
		geometry.setAttribute('position', plane.attributes.position!);
		geometry.setAttribute('normal', plane.attributes.normal!);
		for (const a of [this.boats, this.work]) a.setUsage(DynamicDrawUsage);
		geometry.setAttribute('aBoat', this.boats);
		geometry.setAttribute('aWork', this.work);
		const material = new MeshStandardMaterial({ roughness: 0.6, transparent: true });
		material.depthWrite = false;
		material.onBeforeCompile = (shader) => {
			shader.uniforms.uTime = shared.uTime;
			shader.vertexShader = shader.vertexShader
				.replace('#include <common>', `#include <common>${VERTEX}`)
				.replace(
					'#include <begin_vertex>',
					`vStrip = vec2(position.x, position.z + 0.5);
					vWork = aWork;
					vec2 away = vec2(aBoat.z, aBoat.w);
					vec2 churnAt = aBoat.xy + away * vStrip.y * ${LONG.toFixed(1)} + vec2(away.y, -away.x) * position.x;
					vPlace = churnAt;
					vec3 transformed = vec3(churnAt.x, position.y, churnAt.y);`
				);
			shader.fragmentShader = shader.fragmentShader
				.replace('#include <common>', `#include <common>${FOAM}`)
				.replace('#include <map_fragment>', ALPHA);
		};
		material.customProgramCacheKey = () => 'boat-churn';
		this.mesh = new Mesh(geometry, material);
		this.mesh.frustumCulled = false;
		this.mesh.receiveShadow = true;
		this.mesh.position.y = LEVEL + 0.008;
		this.mesh.name = 'churn';
	}

	/** The strip of one boat; `work` is how hard its wheel turns, 0 to 1. */
	put(x: number, z: number, yaw: number, work: number): void {
		if (work <= 0.03 || this.used >= MOST) return;
		const i = this.used++;
		const [ax, az] = [Math.sin(yaw), -Math.cos(yaw)];
		this.boats.setXYZW(i, x - ax * (END - 0.25), z - az * (END - 0.25), -ax, -az);
		this.work.setX(i, Math.min(work, 1));
	}

	done(): void {
		this.mesh.geometry.instanceCount = this.used;
		this.mesh.visible = this.used > 0;
		this.boats.needsUpdate = this.work.needsUpdate = true;
		this.used = 0;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
	}
}
