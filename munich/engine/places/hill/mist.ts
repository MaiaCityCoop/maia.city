// The damp of a clear evening: it gathers over the meadows below the temple, layer behind layer
// between the rows of trees, and the low sun lights it. The city's air is the same everywhere, so
// the park's own mist is told here, as veils one behind the other round the hill. Only somebody up
// there looks through all of them; down on the meadow there is nothing to see.
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three';
import type { HeightAt } from '../../../city/height';
import type { Frame } from '../../part';
import { HILL } from '../../riverside/hill';
import { AIR_GLSL } from '../../sky/air.glsl';
import { sky } from '../../sky/uniforms';

/** Metres from the temple at which a veil hangs, and the share of light it keeps back. */
const VEILS = [
	[135, 0.13],
	[215, 0.16],
	[330, 0.19],
	[500, 0.22],
	[760, 0.24],
	[1100, 0.24]
] as const;
/** Heights over the ground at which a veil begins, is thickest and ends. */
const RISE = [0, 4, 11, 32] as const;
const THICK = [0, 1, 0.7, 0] as const;
/** The part of the round that is open: from south over west to north-west. */
const [FROM, TO, STEPS] = [Math.PI * 0.42, Math.PI * 1.3, 72] as const;

const VERTEX = /* glsl */ `
attribute float thick;
varying float vThick;
varying vec3 vSpot;
void main() {
	vThick = thick;
	vSpot = position;
	gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
const FRAGMENT = /* glsl */ `
varying float vThick;
varying vec3 vSpot;
uniform float uMist, uDrift;
${AIR_GLSL}
float hash2(vec2 p) {
	p = fract(p * vec2(0.1031, 0.1137));
	p += dot(p, p.yx + 33.33);
	return fract((p.x + p.y) * p.x);
}
float puff(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x),
		mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
void main() {
	vec3 dir = normalize(vSpot - cameraPosition);
	vec2 at = vec2(dot(vSpot.xz, vec2(0.7, -0.7)) * 0.011 + uDrift, vSpot.y * 0.05);
	float wisp = 0.45 + 0.75 * puff(at) + 0.35 * puff(at * 2.7 + 4.0);
	gl_FragColor = vec4(fogLight(dir), clamp(vThick * wisp * uMist, 0.0, 0.9));
}`;

function veils(height: HeightAt): BufferGeometry {
	const [pos, thick, index]: number[][] = [[], [], []];
	// Far ones first, so that each lies over what is behind it.
	for (const [far, much] of [...VEILS].reverse())
		for (let i = 0; i <= STEPS; i++) {
			const t = i / STEPS;
			const a = FROM + (TO - FROM) * t;
			const [x, z] = [HILL.at[0] + Math.cos(a) * far, HILL.at[1] + Math.sin(a) * far];
			const ground = height(x, z);
			const side = Math.min(t / 0.12, (1 - t) / 0.12, 1);
			RISE.forEach((up, k) => {
				const p = pos!.length / 3;
				pos!.push(x, ground + up, z);
				thick!.push(THICK[k]! * much * side);
				if (i === STEPS || k === RISE.length - 1) return;
				const next = p + RISE.length;
				index!.push(p, p + 1, next, next, p + 1, next + 1);
			});
		}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(pos!), 3));
	g.setAttribute('thick', new BufferAttribute(new Float32Array(thick!), 1));
	g.setIndex(index!);
	return g;
}

const ramp = (a: number, b: number, v: number) => Math.min(Math.max((v - a) / (b - a), 0), 1);

export class Mist {
	readonly object: Mesh<BufferGeometry, ShaderMaterial>;
	private readonly foot: number;

	constructor(height: HeightAt) {
		this.foot = height(...HILL.at);
		this.object = new Mesh(
			veils(height),
			new ShaderMaterial({
				uniforms: { ...sky, uMist: { value: 0 }, uDrift: { value: 0 } },
				...{ vertexShader: VERTEX, fragmentShader: FRAGMENT },
				...{ transparent: true, depthWrite: false, side: DoubleSide }
			})
		);
		this.object.renderOrder = 4;
	}

	/** How much of it there is: a low sun, still and clear air, and the viewer up on the hill. */
	update({ camera, sun, air, time }: Frame): void {
		const { x, y, z } = camera.position;
		const up =
			ramp(5, 11, y - this.foot) * ramp(60, 40, Math.hypot(x - HILL.at[0], z - HILL.at[1]));
		const low = ramp(17, 7, sun.altitude) * ramp(-9, -2, sun.altitude);
		const { uMist, uDrift } = this.object.material.uniforms;
		uMist!.value = up * low * (1 - ramp(0.3, 0.8, air.cover)) * (1 - ramp(0, 0.2, air.rain));
		uDrift!.value = time * 0.004;
		this.object.visible = uMist!.value > 0.01;
	}

	dispose(): void {
		this.object.geometry.dispose();
		this.object.material.dispose();
	}
}
