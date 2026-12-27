// The ways up the hill of the Monopteros: gravel laid on the slope, a stone step for every
// hand's breadth it rises, the paved ring round the temple, and the tracks feet have worn into the
// grass. All of it asks the hill's own sum for its height, so nothing floats and nothing sinks.
import {
	BufferAttribute,
	BufferGeometry,
	Group,
	type Material,
	Mesh,
	MeshStandardMaterial
} from 'three';
import type { Pt } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import { Mould, type V3 } from '../../lake/seehaus/mould';
import { also, built, painted } from '../../lake/seehaus/skins';
import { chance } from '../../people/random';
import { HILL } from '../../riverside/hill';
import { weathered } from '../../surface';
import { type Climb, CLIMBS, RING } from '../site';
import { gravel, thinning } from '../garden/gravel';
import { liftAt } from '../garden/ground';
import type { Rug } from './sitters';
import { FORK, rounded } from './ways';

const STEP = 0.45;
/** Metres the gravel and the soil lie over the grass. */
const OVER = 0.05;
const RISE = 0.155;
/** Metres one end of a step may lie lower than the other. */
const SKEW = 0.16;

type Spot = { x: number; z: number; dx: number; dz: number; s: number };
/** Even steps along a line whose corners are rounded off first. */
export function walk(line: readonly Pt[], step = STEP): Spot[] {
	const now = rounded(line);
	const out: Spot[] = [];
	let [gone, next] = [0, 0];
	for (let i = 1; i < now.length; i++) {
		const [a, b] = [now[i - 1]!, now[i]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const [dx, dz] = [(b[0] - a[0]) / (long || 1), (b[1] - a[1]) / (long || 1)];
		for (; next <= gone + long; next += step) {
			const t = next - gone;
			out.push({ x: a[0] + dx * t, z: a[1] + dz * t, dx, dz, s: next });
		}
		gone += long;
	}
	return out;
}

/** A band over the grass, ragged at its edges: `rim` runs to 0 there. */
class Bands {
	private readonly pos: number[] = [];
	private readonly normal: number[] = [];
	private readonly rim: number[] = [];
	private readonly index: number[] = [];

	constructor(private readonly height: HeightAt) {}

	private corner(x: number, z: number, rim: number): void {
		const h = this.height;
		const [gx, gz] = [h(x + 0.3, z) - h(x - 0.3, z), h(x, z + 0.3) - h(x, z - 0.3)];
		const l = Math.hypot(gx, 0.6, gz);
		this.pos.push(x, h(x, z) + liftAt(rim, OVER), z);
		this.normal.push(-gx / l, 0.6 / l, -gz / l);
		this.rim.push(rim);
	}

	add(spots: readonly Spot[], wide: number, closed = false): void {
		const across = [-0.5, -0.32, 0, 0.32, 0.5];
		const first = this.pos.length / 3;
		spots.forEach(({ x, z, dx, dz }, i) => {
			// It runs out into the grass at its ends, but not where three ways meet.
			const fork = Math.hypot(x - FORK.x, z - FORK.z) < 1.7;
			const end = closed || fork ? 1 : Math.min(i, spots.length - 1 - i, 3) / 3;
			for (const a of across) {
				const side = a * (wide + 0.5);
				this.corner(x - dz * side, z + dx * side, Math.min(1.2 * end, Math.abs(a) > 0.4 ? 0 : 1.2));
			}
		});
		for (let i = 0; i + 1 < spots.length; i++)
			for (let k = 0; k < 4; k++) {
				const p = first + i * 5 + k;
				this.index.push(p, p + 5, p + 1, p + 1, p + 5, p + 6);
			}
	}

	geometry(): BufferGeometry {
		const g = new BufferGeometry();
		const put = (name: string, from: number[], n: number) =>
			g.setAttribute(name, new BufferAttribute(new Float32Array(from), n));
		put('position', this.pos, 3);
		put('normal', this.normal, 3);
		put('uv', new Array((this.pos.length / 3) * 2).fill(0) as number[], 2);
		put('rim', this.rim, 1);
		// Walked from below, a band's front has to look up whichever way it runs.
		const { pos, index } = this;
		for (let i = 0; i < index.length; i += 3) {
			const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
			const up =
				(pos[b + 2]! - pos[a + 2]!) * (pos[c]! - pos[a]!) -
				(pos[b]! - pos[a]!) * (pos[c + 2]! - pos[a + 2]!);
			if (up < 0) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
		}
		g.setIndex(index);
		return g;
	}
}

/** Where a step lies: its front edge's middle and the way uphill. */
export type Stair = { x: number; z: number; y: number; dx: number; dz: number; wide: number };
/** One step for every RISE metres, wherever the way is too steep for gravel. */
export function stairsOf({ line, wide, steps }: Climb, height: HeightAt): Stair[] {
	if (!steps) return [];
	const spots = walk(line, 0.05);
	const up = height(...line[line.length - 1]!) > height(...line[0]!);
	const way = up ? spots : [...spots].reverse().map((s) => ({ ...s, dx: -s.dx, dz: -s.dz }));
	const out: Stair[] = [];
	let last = height(way[0]!.x, way[0]!.z);
	let flat = 0;
	for (const { x, z, dx, dz } of way) {
		const y = height(x, z);
		flat += 0.05;
		if (y - last < RISE) continue;
		// Where the ways fork the ground falls to one side; there it stays gravel.
		const side = wide / 2;
		const fall = height(x - dz * side, z + dx * side) - height(x + dz * side, z - dx * side);
		if (flat < 1.4 && Math.abs(fall) < SKEW) out.push({ x, z, y, dx, dz, wide });
		last = y;
		flat = 0;
	}
	return out;
}

/**
 * Half the length of a step's stone, where its front and its back are along the way, and how far
 * its top stands over the slope at the step's place: in front one sees a riser of a hand's breadth,
 * and behind the gravel runs up to it.
 */
export const BLOCK = {
	half: (s: Stair) => s.wide / 2 + 0.05,
	front: -0.22,
	back: 0.18,
	top: 0.085
} as const;

/** A block of stone, its edges rounded by two hundred years of shoes, its foot in the soil. */
function block(m: Mould, s: Stair, n: number, height: HeightAt): void {
	const { front, back, top } = BLOCK;
	const half = BLOCK.half(s);
	const tone = 0.82 + chance(n, 3) * 0.3;
	// It lies as the ground lies from one end to the other.
	const end = (side: number) => height(s.x - s.dz * side, s.z + s.dx * side);
	const lean = (end(half) - end(-half)) / (2 * half) + (chance(n, 4) - 0.5) * 0.01;
	const at = (side: number, y: number, ahead: number): V3 => [
		s.x - s.dz * side + s.dx * ahead,
		s.y + y + side * lean,
		s.z + s.dx * side + s.dz * ahead
	];
	/** The lower edge: a hand's breadth under the ground, whatever that does at this corner. */
	const foot = (side: number, ahead: number): V3 => {
		const [x, y, z] = at(side, -0.2, ahead);
		return [x, Math.min(y, height(x, z) - 0.1), z];
	};
	const [l, r] = [-half, half];
	m.tint = [tone, tone * 0.99, tone * 0.96];
	m.quad(at(r, top, front + 0.02), at(l, top, front + 0.02), at(l, top, back), at(r, top, back));
	m.quad(
		at(r, top - 0.025, front),
		at(l, top - 0.025, front),
		at(l, top, front + 0.02),
		at(r, top, front + 0.02)
	);
	m.tint = [tone * 0.72, tone * 0.7, tone * 0.66];
	m.quad(foot(r, front), foot(l, front), at(l, top - 0.025, front), at(r, top - 0.025, front));
	m.quad(foot(l, front), foot(l, back), at(l, top, back), at(l, top - 0.02, front));
	m.quad(foot(r, back), foot(r, front), at(r, top - 0.02, front), at(r, top, back));
}

const RUGS: readonly V3[] = [
	[0.42, 0.06, 0.05],
	[0.06, 0.1, 0.22],
	[0.5, 0.45, 0.36],
	[0.1, 0.18, 0.08],
	[0.4, 0.3, 0.06]
];
/** A blanket on the grass, striped, never quite smooth. */
function blanket(m: Mould, rug: Rug, height: HeightAt): void {
	const [n, k] = [9, 7];
	const colour = RUGS[Math.floor(chance(rug.seed, 31) * RUGS.length)]!;
	const [c, s] = [Math.cos(rug.turn), Math.sin(rug.turn)];
	const at = (i: number, j: number): V3 => {
		const [u, v] = [(i / n - 0.5) * 1.9, (j / k - 0.5) * 1.5 + 0.1];
		const [x, z] = [rug.x + u * c - v * s, rug.z + u * s + v * c];
		return [x, height(x, z) + 0.075 + 0.02 * chance(rug.seed + i * 16 + j, 32), z];
	};
	for (let i = 0; i < n; i++)
		for (let j = 0; j < k; j++) {
			const pale = i % 3 === 1 ? 0.35 : 0;
			m.tint = colour.map((v) => v + (0.6 - v) * pale) as unknown as V3;
			m.quad(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j));
		}
}

/** Soil that no grass holds any more, dust in summer, dark in the rain. */
function soil(): Material {
	const m = weathered(new MeshStandardMaterial({ color: 0x7a6547, roughness: 1 }), {
		soak: 0.5,
		film: 0.25,
		head: 'varying float vRim;',
		colour: /* glsl */ `
			float dust = cityNoise(vCity.xz * 2.3) * 0.5 + cityNoise(vCity.xz * 9.0) * 0.3 + cityNoise(vCity.xz * 47.0) * 0.2;
			diffuseColor.rgb *= 0.6 + 0.75 * dust;
			vec2 soilAt = vCity.xz - vec2(${HILL.at[0].toFixed(1)}, ${HILL.at[1].toFixed(1)});
			float soilFoot = max(length(dFdx(soilAt)), length(dFdy(soilAt)));
			${thinning('soilAt', 'soilFoot')}`
	});
	return also(m, 'track', (shader) => {
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute float rim;\nvarying float vRim;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = rim;');
	});
}

export class Paths {
	readonly object = new Group();
	private readonly rugs: Mesh;
	private readonly meshes: Mesh[] = [];

	/** `height` is the land with the hill on it. */
	constructor(height: HeightAt, rugs: readonly Rug[]) {
		const [laid, worn] = [new Bands(height), new Bands(height)];
		for (const { line, wide, steps } of CLIMBS) (steps ? laid : worn).add(walk(line), wide);
		const ring = Array.from({ length: 65 }, (_, i) => {
			const a = (i / 64) * Math.PI * 2;
			const [dx, dz] = [-Math.sin(a), Math.cos(a)];
			return {
				...{ x: HILL.at[0] + Math.cos(a) * RING.r, z: HILL.at[1] + Math.sin(a) * RING.r },
				...{ dx, dz, s: a }
			};
		});
		laid.add(ring, RING.wide, true);
		const stone = new Mould();
		CLIMBS.flatMap((c) => stairsOf(c, height)).forEach((s, n) => block(stone, s, n, height));
		const cloth = new Mould();
		for (const rug of rugs) blanket(cloth, rug, height);
		this.rugs = this.mesh(cloth.geometry(), painted(0xffffff, 0.95), false);
		this.mesh(laid.geometry(), gravel(), false);
		this.mesh(worn.geometry(), soil(), false);
		this.mesh(stone.geometry(), built('granite', 0x9c968a, 0.8), true);
	}

	private mesh(geometry: BufferGeometry, material: Material, cast: boolean): Mesh {
		const mesh = new Mesh(geometry, material);
		mesh.castShadow = cast;
		mesh.receiveShadow = true;
		mesh.matrixAutoUpdate = false;
		this.object.add(mesh);
		this.meshes.push(mesh);
		return mesh;
	}

	/** Blankets lie there while people do. */
	update(share: number): void {
		this.rugs.visible = share > 0.3;
	}

	dispose(): void {
		for (const mesh of this.meshes) mesh.geometry.dispose();
	}
}
