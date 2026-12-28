// The rails: polished by wheels on top, brown at the sides. From far away a rail is much thinner
// than a pixel; there it is drawn as wide as one and fainter, so the lines run on to the horizon
// and do not break into dots.
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial } from 'three';
import type { Frame } from '../../part';
import { weathered } from '../../surface';
import { beside, type Points, railOf } from './points';
import { GAUGE, RAIL, SLEEPER, type Track } from './tracks';

const HEAD = 0.036;
const HIGH = RAIL - SLEEPER;
/** What the upper corner of a side says instead of 0, so that the shader knows how high it is. */
const UP = 0.3;

/** One place of a rail: where, how high, the way to its right. */
type Row = { x: number; y: number; z: number; rx: number; rz: number };

class Strips {
	private readonly at: number[] = [];
	private readonly normal: number[] = [];
	private readonly out: number[] = [];
	private readonly index: number[] = [];

	/** A piece of rail from row to row; `dull` is how brown its head is. */
	add(rows: readonly Row[], dull: number): void {
		const first = this.at.length / 3;
		rows.forEach(({ x, y, z, rx, rz }, i) => {
			// Foot, head, head, foot: the sides and the running face have corners of their own.
			for (const [s, up, top] of [
				[-1, -HIGH, 0],
				[-1, 0, UP],
				[-1, 0, 1],
				[1, 0, 1],
				[1, 0, UP],
				[1, -HIGH, 0]
			] as const) {
				this.at.push(x + rx * s * HEAD, y + up, z + rz * s * HEAD);
				this.normal.push(...(top === 1 ? [0, 1, 0] : [rx * s, 0.6, rz * s]));
				this.out.push(rx * s, rz * s, top, dull);
			}
			if (!i) return;
			for (const k of [0, 2, 4]) {
				const a = first + (i - 1) * 6 + k;
				this.index.push(a, a + 6, a + 7, a, a + 7, a + 1);
			}
		});
	}

	*build(): Generator<void, BufferGeometry> {
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3));
		yield;
		g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
		yield;
		// A direction and two shares: a byte for each is finer than the eye.
		const out = new Int8Array(this.out.length);
		for (let i = 0; i < out.length; i++) out[i] = Math.round(this.out[i]! * 127);
		yield;
		g.setAttribute('beside', new BufferAttribute(out, 4, true));
		yield;
		g.setIndex(this.index);
		return g;
	}
}

/** A rail `t` metres right of the middle of its track, all of it or between two places. */
class Rail {
	private readonly rows: Row[];
	constructor(
		private readonly track: Track,
		t: number,
		lift: number
	) {
		this.rows = track.line.map((_, i): Row => {
			const { at, right } = beside(track.line, i, t);
			return { x: at[0], y: track.high[i]! + lift, z: at[1], rx: right[0], rz: right[1] };
		});
	}

	/** The rows between two places, metres along the track. */
	part(a: number, b: number): Row[] {
		const { from } = this.track;
		const inner = this.rows.filter((_, i) => from[i]! > a + 0.02 && from[i]! < b - 0.02);
		return [this.at(a), ...inner, this.at(b)];
	}

	private at(s: number): Row {
		const { from } = this.track;
		let i = 1;
		while (i < from.length - 1 && from[i]! < s) i++;
		const [p, q] = [this.rows[i - 1]!, this.rows[i]!];
		const u = Math.min(Math.max((s - from[i - 1]!) / (from[i]! - from[i - 1]! || 1), 0), 1);
		const mix = (k: keyof Row) => p[k] + (q[k] - p[k]) * u;
		return { x: mix('x'), y: mix('y'), z: mix('z'), rx: mix('rx'), rz: mix('rz') };
	}
}

/** Half the length of a check rail, and how far inside the running rail it lies. */
const [CHECK, INSIDE] = [2.1, 2 * HEAD + 0.045];

/** The rails of all tracks, a few at a time. */
export function* railShape(
	tracks: readonly Track[],
	{ cuts, checks }: Points
): Generator<void, BufferGeometry> {
	const strips = new Strips();
	for (const [n, track] of tracks.entries()) {
		if (n % 5 === 4) yield;
		const dull = track.wood ? 0.6 : 0.08;
		for (const side of [-1, 1] as const) {
			const rail = new Rail(track, (side * GAUGE) / 2, (n % 7) * 0.002);
			let a = 0;
			for (const { from, to } of cuts.get(railOf(n, side)) ?? []) {
				if (from > a + 0.05) strips.add(rail.part(a, from), dull);
				a = Math.max(a, to);
			}
			if (a < track.long - 0.05) strips.add(rail.part(a, track.long), dull);
			const own = checks.filter((c) => c.track === n && c.side === side);
			if (!own.length) continue;
			const inner = new Rail(track, side * (GAUGE / 2 - INSIDE), 0.012);
			for (const { at } of own)
				if (at > CHECK && at < track.long - CHECK)
					strips.add(inner.part(at - CHECK, at + CHECK), 1);
		}
	}
	yield;
	return yield* strips.build();
}

const COLOUR = /* glsl */ `
	float railTop = step(0.5, vRail.x);
	float streak = cityNoise(vec2(dot(vCity.xz, vec2(1.0, 0.1)) * 0.35, vRail.y * 40.0));
	vec3 steel = mix(vec3(0.62, 0.6, 0.57), vec3(0.32, 0.2, 0.13), clamp(vRail.y * (0.6 + 0.8 * streak), 0.0, 1.0));
	vec3 brown = vec3(0.2, 0.115, 0.07) * (0.7 + 0.6 * cityNoise(vCity.xz * 5.0));
	// Head, web and foot: the side is flat, but the web lies back in the shade of the head.
	float side = clamp(vRail.x / ${UP.toFixed(1)}, 0.0, 1.0);
	float web = smoothstep(0.14, 0.22, side) * (1.0 - smoothstep(0.68, 0.76, side));
	brown *= mix(1.1, 0.42 + 0.3 * smoothstep(0.7, 0.2, side), web);
	diffuseColor.rgb = mix(brown, steel, railTop);
	// What is drawn wider than it is shows the ballast between.
	diffuseColor.rgb = mix(vec3(0.15, 0.115, 0.085), diffuseColor.rgb, vRail.z);`;

/** Metres one pixel covers for each metre it is away. */
export const pixelOf = ({ camera }: Frame): number =>
	(2 * Math.tan((camera.fov * Math.PI) / 360)) / (globalThis.innerHeight || 1080);

export class Rails {
	readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
	readonly pixel = { value: 0.001 };

	constructor(shape: BufferGeometry) {
		const m = weathered(new MeshStandardMaterial({ roughness: 0.3, side: 2 }), {
			...{ soak: 0.1, film: 0.2, snow: false, head: 'varying vec3 vRail;', colour: COLOUR },
			rough: 'roughnessFactor = mix(0.85, 0.24 + 0.4 * vRail.y, railTop);'
		});
		const before = m.onBeforeCompile;
		m.onBeforeCompile = (shader, gl) => {
			before.call(m, shader, gl);
			shader.uniforms.uPixel = this.pixel;
			shader.vertexShader = shader.vertexShader
				.replace(
					'#include <common>',
					'#include <common>\nattribute vec4 beside;\nvarying vec3 vRail;\nuniform float uPixel;'
				)
				.replace(
					'#include <begin_vertex>',
					`#include <begin_vertex>
					float railFar = distance(transformed, cameraPosition);
					float railShown = max(${HEAD.toFixed(4)}, railFar * uPixel * 0.55);
					vRail = vec3(beside.z, beside.w, ${HEAD.toFixed(4)} / railShown);
					transformed.xz += beside.xy * (railShown - ${HEAD.toFixed(4)});
					transformed.y += railFar * 0.0004;`
				);
			shader.fragmentShader = shader.fragmentShader.replace(
				'#include <metalnessmap_fragment>',
				'#include <metalnessmap_fragment>\nmetalnessFactor = 0.9 * railTop * (0.25 + 0.75 * vRail.z) * (1.0 - vRail.y);'
			);
		};
		const key = m.customProgramCacheKey();
		m.customProgramCacheKey = () => `rails ${key}`;
		this.mesh = new Mesh(shape, m);
		this.mesh.name = 'rails';
		this.mesh.receiveShadow = true;
		this.mesh.matrixAutoUpdate = false;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
	}
}
