// What the rails lie on: a wide field of ballast, brown from a hundred years of brake dust, and on
// it for every track a bank with its sleepers. Weeds stand where seldom a train runs.
import { BufferAttribute, BufferGeometry, Mesh, type MeshStandardMaterial } from 'three';
import type { HeightAt } from '../../../city/height';
import type { Season } from '../../../film/types';
import { material } from '../../materials';
import { BALLAST, SLEEPER, type Track } from './tracks';

const CELL = 4;
/** Metres beside a track up to which nothing but ballast lies. */
const REACH = 5.2;

/** A square of the field as one number, and back. */
const [WIDE, HALF] = [8192, 4096];
const keyOf = (u: number, v: number): number => (u + HALF) * WIDE + v + HALF;

/** The squares near a track, a few tracks at a time. */
function* near(tracks: readonly Track[]): Generator<void, Set<number>> {
	const cells = new Set<number>();
	for (const [n, { line }] of tracks.entries()) {
		if (n % 6 === 5) yield;
		for (let i = 1; i < line.length; i++) {
			const [[ax, az], [bx, bz]] = [line[i - 1]!, line[i]!];
			const n = Math.max(Math.ceil(Math.hypot(bx - ax, bz - az) / CELL), 1);
			for (let k = 0; k < n; k++) {
				const [x, z] = [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n];
				for (let u = Math.floor((x - REACH) / CELL); u <= Math.floor((x + REACH) / CELL); u++)
					for (let v = Math.floor((z - REACH) / CELL); v <= Math.floor((z + REACH) / CELL); v++)
						cells.add(keyOf(u, v));
			}
		}
	}
	return cells;
}

/** The open ground between the tracks, as one sheet of small squares that follows the land. */
export function* field(tracks: readonly Track[], land: HeightAt): Generator<void, BufferGeometry> {
	const cells = yield* near(tracks);
	const known = new Map<number, number>();
	const at: number[] = [];
	const index: number[] = [];
	const corner = (u: number, v: number): number => {
		const key = keyOf(u, v);
		let i = known.get(key);
		if (i === undefined) {
			const [x, z] = [u * CELL, v * CELL];
			// At the rim the sheet dips under the lawn beside it.
			const inside = [0, -1].every((du) => [0, -1].every((dv) => cells.has(keyOf(u + du, v + dv))));
			i = at.length / 3;
			at.push(x, land(x, z) + (inside ? BALLAST : -0.06), z);
			known.set(key, i);
		}
		return i;
	};
	let n = 0;
	for (const cell of cells) {
		if (++n % 1500 === 0) yield;
		const [u, v] = [Math.floor(cell / WIDE) - HALF, (cell % WIDE) - HALF];
		const [a, b, c, d] = [corner(u, v + 1), corner(u + 1, v + 1), corner(u + 1, v), corner(u, v)];
		index.push(a, b, c, a, c, d);
	}
	yield;
	return shaped(at, index);
}

/** Metres from the middle and over the land of the corners of a bank. */
const BANK = [
	[-2.35, BALLAST - 0.05],
	[-1.62, SLEEPER],
	[1.62, SLEEPER],
	[2.35, BALLAST - 0.05]
] as const;

/** The banks of all tracks; `bed` says where on it one is, for the sleepers. */
export function banks(tracks: readonly Track[], land: HeightAt): BufferGeometry {
	const [at, bed, index]: [number[], number[], number[]] = [[], [], []];
	tracks.forEach(({ line, from, wood }, n) => {
		const first = at.length / 3;
		// Where two tracks meet one bank lies a finger's breadth over the other.
		const over = (n % 7) * 0.004;
		line.forEach(([x, z], i) => {
			const [p, q] = [line[Math.max(i - 1, 0)]!, line[Math.min(i + 1, line.length - 1)]!];
			const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
			const [ux, uz] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
			const y = land(x, z);
			for (const [t, up] of BANK) {
				at.push(x - uz * t, y + up + over, z + ux * t);
				bed.push(from[i]!, t, wood ? 1 : 0, 1);
			}
			if (!i) return;
			for (let k = 0; k < 3; k++) {
				const a = first + (i - 1) * 4 + k;
				index.push(a, a + 1, a + 5, a, a + 5, a + 4);
			}
		});
	});
	const g = shaped(at, index);
	g.setAttribute('bed', new BufferAttribute(new Float32Array(bed), 4));
	return g;
}

function shaped(at: number[], index: number[]): BufferGeometry {
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
	g.setIndex(index);
	g.computeVertexNormals();
	// Seen from above whatever way round a track was drawn.
	const n = g.getAttribute('normal');
	for (let i = 0; i < n.count; i++)
		if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
	g.setAttribute('bed', new BufferAttribute(new Float32Array((at.length / 3) * 4), 4));
	return g;
}

const HEAD = /* glsl */ `
varying vec4 vBed;
uniform vec2 uGreen;
/** How the stone under this pixel lies: its slope, told to the light further down. */
vec2 bedLean = vec2(0.0);
/** Broken stone: how far the middle of the nearest stone is, and of the second, and its own number. */
vec3 bedStone(vec2 p) {
	vec2 cell = floor(p), in_ = fract(p);
	vec3 best = vec3(9.0, 9.0, 0.0);
	vec2 to = vec2(0.0);
	for (int j = -1; j <= 1; j++)
		for (int i = -1; i <= 1; i++) {
			vec2 at = vec2(float(i), float(j));
			vec2 own = cell + at;
			vec2 off = at + vec2(cityHash(own), cityHash(own + 17.3)) - in_;
			float turn = 3.1 * cityHash(own + 5.1);
			vec2 way = vec2(cos(turn), sin(turn));
			float far = length(vec2(dot(off, way) * 1.35, dot(off, vec2(-way.y, way.x)) * 0.85));
			if (far < best.x) {
				best = vec3(far, best.x, cityHash(own + 31.7));
				to = off;
			} else best.y = min(best.y, far);
		}
	// Every stone broke along two or three planes, and each of them looks another way.
	float a = best.z * 37.0;
	float half_ = step(0.12 * sin(a * 3.0), dot(to, vec2(cos(a), sin(a))));
	half_ += 2.0 * step(0.16, dot(to, vec2(cos(a + 2.0), sin(a + 2.0))));
	vec2 seed = vec2(best.z * 91.0, half_ * 7.0);
	bedLean = (vec2(cityHash(seed), cityHash(seed + 4.7)) - 0.5) * 0.8 - to * 0.4;
	return best;
}`;

const COLOUR = /* glsl */ `
	vec2 fieldAt = vCity.xz - vec2(-2010.0, -470.0);
	// How much ground a pixel covers, by its area: at a flat angle its longer side alone would wipe
	// out stones one can still see.
	float bedFoot = sqrt(length(dFdx(vCity)) * length(dFdy(vCity)));
	float broad = cityNoise(fieldAt * vec2(0.021, 0.16)) * 0.6 + cityNoise(fieldAt * 0.37) * 0.4;
	float fine = cityNoise(fieldAt * 2.3) * 0.5 + cityNoise(fieldAt * 7.9) * 0.5;
	// Rust and brake dust: strongest beside the rails and where trains wait.
	vec3 rusty = diffuseColor.rgb * vec3(1.02, 0.86, 0.72);
	diffuseColor.rgb = mix(diffuseColor.rgb, rusty, 0.2 + 0.75 * broad);
	diffuseColor.rgb *= 0.6 + 0.5 * broad + 0.3 * (fine - 0.5);
	// Coarse stones still make a rough pattern where single ones are too small to see, and old oil,
	// coal and sweepings lie about in patches.
	float grit = cityNoise(fieldAt * 8.3 + 3.0) * 0.5 + cityNoise(fieldAt.yx * 14.9) * 0.5;
	diffuseColor.rgb *= 1.0 + (grit - 0.5) * 1.0 * (1.0 - smoothstep(0.08, 0.3, bedFoot));
	float patchy = smoothstep(0.6, 0.78, cityNoise(fieldAt * vec2(0.11, 0.5) + 71.0));
	diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.48, 0.47), patchy * 0.75);
	// Single stones, pale and dark, as far as one can tell them apart; then a grain that thins out
	// the more of them share a pixel.
	float luck = 0.5;
	float close = 1.0 - smoothstep(0.012, 0.07, bedFoot);
	float grain = cityHash(floor(fieldAt / 0.055)) - 0.5;
	diffuseColor.rgb *= 1.0 + grain * 0.8 * min(1.0, 0.045 / bedFoot) * (1.0 - close) * (1.0 - smoothstep(0.15, 0.5, bedFoot));
	if (close > 0.0) {
		float size = cityNoise(fieldAt * 3.7 + 11.0) > 0.52 ? 0.066 : 0.045;
		vec3 stone = bedStone(fieldAt / size);
		luck = stone.z;
		float tone = 0.7 + 0.5 * luck * luck + 0.3 * step(0.9, luck);
		// Between two stones it is dark where they gape, and not at all where they touch.
		float gape = cityHash(vec2(luck * 53.0, 2.0));
		tone *= mix(1.0, smoothstep(0.0, 0.34, stone.y - stone.x), 0.25 + 0.6 * gape * gape);
		vec3 tint = mix(vec3(1.1, 0.95, 0.82), vec3(0.94, 1.0, 1.05), smoothstep(0.35, 0.65, fract(luck * 7.0)));
		diffuseColor.rgb *= mix(vec3(1.0), tone * tint * 1.12, close);
		bedLean *= close;
	}
	float weedy = cityNoise(fieldAt * vec2(0.055, 0.32) + 31.0);
	float tufts = cityNoise(fieldAt * 1.9 + 5.0) * 0.55 + cityNoise(fieldAt * 6.1) * 0.45;
	float room = 1.0;
	if (vBed.w > 0.5) {
		float along = vBed.x, across = abs(vBed.y);
		float used = 1.0 - 0.6 * vBed.z;
		float dust = exp(-pow((across - 0.75) / 0.3, 2.0)) * 0.55 + exp(-across * across * 3.0) * 0.3;
		diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.5, 0.4), dust);
		float tie = abs(fract(along / 0.6) - 0.5) * 0.6;
		float soft = 0.006 + bedFoot * 0.6;
		float ends = 1.0 - smoothstep(1.29 - soft, 1.29 + soft, across + 0.03 * cityHash(vec2(floor(along / 0.6), 2.0)));
		float lies = (1.0 - smoothstep(0.128 - soft, 0.128 + soft, tie)) * ends;
		// Far away sleepers and gaps melt into one tone.
		lies = mix(lies, 0.43 * ends, smoothstep(0.12, 0.35, bedFoot));
		float own = cityHash(vec2(floor(along / 0.6), 9.0 + vBed.z));
		vec3 concrete = vec3(0.2, 0.182, 0.158) * (0.84 + 0.24 * own);
		vec3 timber = vec3(0.062, 0.047, 0.036) * (0.7 + 0.9 * own) * (0.75 + 0.5 * cityNoise(vec2(across * 2.0, tie * 60.0)));
		vec3 tieColour = mix(concrete, timber, vBed.z) * (0.86 + 0.28 * fine);
		tieColour = mix(tieColour, tieColour * vec3(0.72, 0.5, 0.36), clamp(dust * 1.5, 0.0, 1.0));
		// The stones reach up to the edge of the sleeper and shade it.
		float rim = smoothstep(0.0, 0.03, abs(tie - 0.128)) + smoothstep(0.03, 0.1, bedFoot);
		diffuseColor.rgb = mix(diffuseColor.rgb, tieColour, lies);
		bedLean *= 1.0 - lies;
		diffuseColor.rgb *= (1.0 - ends) + ends * mix(0.6, 1.0, clamp(rim, 0.0, 1.0));
		// Clips and plates that hold the rail.
		float plate = (1.0 - smoothstep(0.13, 0.15, abs(across - 0.754))) * lies * (1.0 - smoothstep(0.02, 0.06, bedFoot));
		diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.034, 0.024), plate * 0.85);
		room = mix(0.12 * vBed.z, 1.0, smoothstep(1.2, 2.1, across)) * (1.0 - lies);
	}
	float weeds = smoothstep(0.56, 0.72, weedy * 0.62 + tufts * 0.42) * room * uGreen.x;
	// Moss and seedlings sit between the stones, never as a coat of paint.
	weeds *= mix(smoothstep(0.35, 0.7, grit * 0.6 + luck * 0.4), 0.5, smoothstep(0.05, 0.25, bedFoot));
	vec3 leaf = mix(vec3(0.052, 0.074, 0.02), vec3(0.17, 0.135, 0.06), clamp(uGreen.y + 0.5 * (cityNoise(fieldAt * 0.8) - 0.5), 0.0, 1.0));
	diffuseColor.rgb = mix(diffuseColor.rgb, leaf * (0.55 + 0.9 * fine), weeds * 0.8);`;

/** How many weeds stand there, and how much of them is dry. */
export const GREEN: Record<Season, [number, number]> = {
	...{ spring: [0.9, 0.05], summer: [1, 0.3], autumn: [0.8, 0.75], winter: [0.35, 0.95] }
};
export type Bed = { material: MeshStandardMaterial; green: { value: [number, number] } };
export function bedding(): Bed {
	const green = { value: [1, 0.2] as [number, number] };
	const m = material('gravel', {
		...{ colour: 0x7a7268, bumps: 1.5, size: 1.7, rough: 0.95 },
		weather: {
			...{ soak: 0.42, head: HEAD, colour: COLOUR }
		}
	});
	const before = m.onBeforeCompile;
	m.onBeforeCompile = (shader, gl) => {
		before.call(m, shader, gl);
		shader.uniforms.uGreen = green;
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec4 bed;\nvarying vec4 vBed;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBed = bed;');
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <lights_physical_fragment>',
			`normal = normalize(normal + (viewMatrix * vec4(bedLean.x, 0.0, bedLean.y, 0.0)).xyz);
			#include <lights_physical_fragment>`
		);
	};
	const key = m.customProgramCacheKey();
	m.customProgramCacheKey = () => `track bed ${key}`;
	return { material: m, green };
}

export const laid = (g: BufferGeometry, m: MeshStandardMaterial, name: string): Mesh => {
	const mesh = new Mesh(g, m);
	mesh.name = name;
	mesh.receiveShadow = true;
	mesh.matrixAutoUpdate = false;
	return mesh;
};
