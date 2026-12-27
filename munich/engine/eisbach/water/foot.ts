// Where the water meets stone: a thin skin on walls, kerbs and deck that is wet as high as the last
// surge reached. Its edge is ragged and rises and sinks as surges run along the wall, and flecks of
// foam cling to it. It lies a finger's breadth before the stone and darkens whatever that is.
import {
	BufferAttribute,
	BufferGeometry,
	CustomBlending,
	Mesh,
	OneFactor,
	OneMinusSrcAlphaFactor,
	ShaderMaterial,
	Sphere,
	Vector3
} from 'three';
import { sky } from '../../sky/uniforms';
import { shared } from '../../surface';
import { EAST, type P3, STRETCH, SURFACE_GLSL, WAVE, WEST, ZERO } from '../plan';
import { FLOW_GLSL } from './flow.glsl';
import type { WaterUniforms } from './material';

/** Metres between two columns, and how far the skin stands off the wall. */
const STEP = 0.4;
const OFF = 0.03;
const LOW = -0.75;
const HIGH = 0.95;

const VERTEX = /* glsl */ `
attribute vec2 inside;
varying vec3 vAt;
varying float vLevel;
varying float vWhite;
uniform float uTime;
${SURFACE_GLSL}
${FLOW_GLSL}
void main() {
	vec3 at = (modelMatrix * vec4(position, 1.0)).xyz;
	vec2 wet = at.xz + inside * 0.12;
	vec2 p = toStream(wet);
	vec4 here = eisbachSurface(wet);
	float s = behindCrest(p);
	float foam = foamHere(p, s, here.y);
	// White clings only where the water beside it is white, and far down the stream nothing does.
	vWhite = smoothstep(0.15, 0.6, foam) * (1.0 - smoothstep(4.0, 13.0, s));
	vLevel = here.x + liftAt(p, s, foam, here.w);
	vAt = vec3(at.x, at.y - (${ZERO.toFixed(3)}), at.z);
	gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vAt;
varying float vLevel;
varying float vWhite;
uniform sampler2D tMatter;
uniform vec3 uLand;
uniform vec3 uWell;
uniform float uTime;
void main() {
	float over = vAt.y - vLevel, along = vAt.z + vAt.x * 0.3;
	float rag = texture2D(tMatter, vec2(along * 0.31, 0.21)).a, fine = texture2D(tMatter, vec2(along, vAt.y) * 0.55).g;
	// Surges run along the wall, each a little higher or lower than the last.
	float surge = (0.5 + 0.5 * sin(1.3 * uTime + 0.9 * along)) * (0.5 + 0.5 * sin(0.7 * uTime - 0.37 * along + 2.0 * rag));
	float reach = 0.09 + 0.17 * surge + 0.08 * rag;
	float wet = 1.0 - smoothstep(reach - 0.09, reach + 0.08, over + (fine - 0.5) * 0.03);
	float fleck = smoothstep(0.62, 0.95, fine) * (1.0 - smoothstep(0.02, 0.13, over)) * smoothstep(-0.12, 0.0, over) * vWhite;
	float dark = 0.55 * wet;
	vec3 light = uLand * uWell.x;
	gl_FragColor = vec4(light * (fleck * 0.6 + 0.006 * wet), max(dark, fleck * 0.75));
}`;

/** Strips along both walls. `inside` points from the wall to the water. */
export function strips(): BufferGeometry {
	const [points, inside, faces]: number[][] = [[], [], []];
	const wall = (line: readonly P3[], to: number) => {
		let first = true;
		line.slice(1).forEach(([x, z, top], i) => {
			const [px, pz, before] = line[i]!;
			const long = pz - Math.max(z, STRETCH.north);
			const high = Math.min(top, before);
			const n = Math.max(Math.ceil(long / STEP), 1);
			for (let k = 0; k <= n; k++) {
				const at = pz - (long * k) / n;
				const here = px + ((x - px) * (pz - at)) / (pz - z) + to * OFF;
				const o = points!.length / 3;
				// The skin ends where the stone does.
				points!.push(here, ZERO + LOW, at, here, ZERO + Math.min(high - 0.05, HIGH), at);
				inside!.push(to, 0, to, 0);
				if (!first && k > 0) faces!.push(o - 2, o - 1, o, o, o - 1, o + 1);
				first = false;
			}
		});
	};
	wall(EAST, -1);
	wall(WEST, 1);
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(Float32Array.from(points!), 3));
	g.setAttribute('inside', new BufferAttribute(Float32Array.from(inside!), 2));
	g.setIndex(faces!);
	g.boundingSphere = new Sphere(new Vector3(WAVE.at[0], ZERO, -698), 34);
	return g;
}

export function foot(water: WaterUniforms): Mesh<BufferGeometry, ShaderMaterial> {
	const material = new ShaderMaterial({
		uniforms: { ...water, uTime: shared.uTime, uLand: sky.uLand },
		...{ vertexShader: VERTEX, fragmentShader: FRAGMENT, side: 2 },
		...{ transparent: true, depthWrite: false, toneMapped: false },
		blending: CustomBlending,
		blendSrc: OneFactor,
		blendDst: OneMinusSrcAlphaFactor
	});
	const mesh = new Mesh(strips(), material);
	mesh.name = 'wet foot';
	return mesh;
}
