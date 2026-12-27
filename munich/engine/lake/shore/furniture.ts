// Benches, lamps, bins, the low railing along the ways and the two wooden piers. Benches, lamps
// and bins stand at their mapped places; the railing is not in the map: photographs show it
// between the ways and the water, a post every two and a half metres with one rail.
import { type BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { Pt } from '../../../city/geo';
import type { Frame, Part } from '../../part';
import { chance } from '../../plants/species';
import { weathered } from '../../surface';
import type { LakeKit } from '../parts';
import { BENCHES, BINS, groundAt, HIRE, isWater, LAMPS, LEVEL, PATHS, toBank } from '../place';
import type { Plan } from './plan';
import { Scatter, type Spot } from './scatter';
import { bar, box, joined, rod } from './solid';

/** The park's bench: seven slats of dark green wood on two iron feet; it looks to -z. */
function bench(): BufferGeometry {
	const parts: BufferGeometry[] = [];
	for (let i = 0; i < 4; i++)
		parts.push(box('wood', [1.9, 0.032, 0.088], [0, 0.44 + i * 0.004, -0.17 + i * 0.104], 0.04));
	for (let i = 0; i < 3; i++)
		parts.push(box('wood', [1.9, 0.095, 0.03], [0, 0.56 + i * 0.125, 0.225 + i * 0.038], 0.3));
	for (const x of [-0.68, 0.68]) {
		parts.push(bar('iron', [x, 0, -0.18], [x, 0.42, -0.14], 0.045));
		parts.push(bar('iron', [x, 0, 0.3], [x, 0.44, 0.18], 0.045));
		parts.push(bar('iron', [x, 0.42, -0.2], [x, 0.43, 0.2], 0.045));
		parts.push(bar('iron', [x, 0.42, 0.18], [x, 0.9, 0.34], 0.045, 0.03));
	}
	return joined(parts);
}

/** A slim iron mast of four metres with a glass cylinder under a flat hat. */
function lamp(): BufferGeometry {
	const mast = [
		[0.085, 0],
		[0.085, 0.42],
		[0.06, 0.47],
		[0.048, 0.6],
		[0.036, 3.5],
		[0.06, 3.53],
		[0.07, 3.58]
	] as const;
	const glass = [
		[0.0, 3.58],
		[0.1, 3.58],
		[0.135, 3.86],
		[0.135, 3.98]
	] as const;
	const hat = [
		[0.135, 3.97],
		[0.225, 3.985],
		[0.16, 4.05],
		[0.05, 4.1],
		[0.02, 4.16],
		[0, 4.17]
	] as const;
	return joined([
		rod('iron', mast, [0, 0, 0], 12),
		rod('glow', glass, [0, 0, 0], 14),
		rod('iron', hat, [0, 0, 0], 14)
	]);
}

function bin(): BufferGeometry {
	const can = [
		[0, 0.12],
		[0.17, 0.12],
		[0.19, 0.72],
		[0.2, 0.73],
		[0.185, 0.73],
		[0.165, 0.2],
		[0, 0.2]
	] as const;
	return joined([
		rod('tin', can, [0, 0, 0], 16),
		rod(
			'iron',
			[
				[0.03, 0],
				[0.03, 0.85],
				[0, 0.87]
			],
			[0.215, 0, 0]
		)
	]);
}

/** A cast post with a ball on it, and the rail to the next one, 2.5 m along +x. */
const post = () =>
	joined([
		rod('iron', [
			[0.042, -0.1],
			[0.042, 0.06],
			[0.034, 0.08],
			[0.031, 0.62],
			[0.045, 0.635],
			[0.045, 0.655],
			[0.028, 0.665],
			[0.04, 0.69],
			[0.03, 0.725],
			[0, 0.735]
		])
	]);

const RAIL = 2.5;
/** Posts stand where a way runs beside the water, on its watery side, two to nine metres from it. */
export function posts(plan: Plan): { spots: Spot[]; rails: [Pt, Pt][] } {
	const spots: Spot[] = [];
	const rails: [Pt, Pt][] = [];
	for (const path of PATHS) {
		if (['trunk', 'residential', 'service', 'steps'].includes(path.kind)) continue;
		for (const side of [1, -1]) {
			let last: Pt | null = null;
			let left = 0;
			for (let i = 1; i < path.line.length; i++) {
				const [a, b] = [path.line[i - 1]!, path.line[i]!];
				const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
				const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
				for (; left < long; left += RAIL) {
					const off = (path.width / 2 + 0.45) * side;
					const [x, z] = [a[0] + ux * left - uz * off, a[1] + uz * left + ux * off];
					const [nx, nz] = [-uz * side, ux * side];
					const bank = toBank(x, z);
					const wet = [3, 5, 7, 9.5].some((d) => isWater(x + nx * d, z + nz * d));
					// The railing ends now and then, and always leaves the shore open at garden and hire.
					const open = chance(Math.floor(x / 37), Math.floor(z / 41)) < 0.3;
					const house =
						Math.hypot(x - HIRE.house[0], z - HIRE.house[1]) < 45 ||
						(x > 1636 && z < -2478 && z > -2600);
					if (bank < 1.6 || bank > 10 || !wet || open || house || plan.at(x, z).way < 0.15) {
						last = null;
						continue;
					}
					const at: Pt = [x, z];
					spots.push({
						x,
						y: groundAt(x, z),
						z,
						turn: chance(x, z) * 6,
						lean: (chance(z, x) - 0.5) * 0.07,
						size: 1,
						shape: 0
					});
					if (last && Math.hypot(last[0] - x, last[1] - z) < RAIL * 1.4) rails.push([last, at]);
					last = at;
				}
				left -= long;
			}
		}
	}
	return { spots, rails };
}

function railing(rails: [Pt, Pt][]): BufferGeometry {
	return joined(
		rails.map(([a, b]) => {
			const y = (p: Pt) => groundAt(p[0], p[1]) + 0.57;
			return bar('iron', [a[0], y(a), a[1]], [b[0], y(b), b[1]], 0.03, 0.035);
		})
	);
}

/** The piers: planks across, a beam under each edge, round posts that stand in the water. */
function piers(): BufferGeometry {
	const parts: BufferGeometry[] = [];
	const deck = LEVEL + HIRE.deck;
	for (const line of HIRE.piers) {
		const [a, b] = [line[0]!, line.at(-1)!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
		const turn = Math.atan2(ux, uz);
		const at = (s: number, off: number, y: number): [number, number, number] => [
			a[0] + ux * s + uz * off,
			y,
			a[1] + uz * s - ux * off
		];
		const half = HIRE.width / 2;
		for (let s = 0.07; s < long; s += 0.148) {
			const luck = chance(s, a[0]);
			const size = [HIRE.width + luck * 0.05, 0.04, 0.138] as const;
			parts.push(
				box('wood', size, at(s, (luck - 0.5) * 0.04, deck - 0.02 + luck * 0.004), 0, turn)
			);
		}
		for (const off of [-half + 0.14, 0, half - 0.14])
			parts.push(box('wood', [0.12, 0.18, long], at(long / 2, off, deck - 0.13), 0, turn));
		for (let s = 0.5; s < long; s += 2.6)
			for (const off of [-half - 0.02, half + 0.02]) {
				const top = 0.34 + 0.1 * chance(s, off);
				const outline = [
					[0.085, -2.4],
					[0.085, top - 0.03],
					[0.07, top],
					[0, top + 0.005]
				] as const;
				parts.push(rod('wood', outline, at(s, off, deck), 9));
			}
	}
	return joined(parts);
}

const PAINT = {
	bench: [0.055, 0.075, 0.05],
	plank: [0.3, 0.25, 0.19]
} as const;

function material(tone: readonly [number, number, number], key: string): MeshStandardMaterial {
	const it = new MeshStandardMaterial({ roughness: 0.6 });
	const vec = (c: readonly number[]) => `vec3(${c.map((v) => v.toFixed(3)).join(', ')})`;
	weathered(it, {
		soak: 0.3,
		head: 'varying float vStuff;\nvarying vec3 vOwn;',
		colour: /* glsl */ `
			int stuff = int(vStuff + 0.5);
			float grain = cityNoise(vOwn.xz * vec2(9.0, 90.0) + vOwn.y * 40.0) * 0.6 + cityNoise(vOwn.xy * vec2(3.0, 60.0)) * 0.4;
			float wear = cityNoise(vCity.xz * 3.1 + vOwn.y * 5.0);
			if (stuff == 0) diffuseColor.rgb = ${vec(tone)} * (0.62 + 0.7 * grain) * (0.8 + 0.4 * wear);
			else if (stuff == 1) diffuseColor.rgb = mix(vec3(0.032, 0.034, 0.033), vec3(0.09, 0.05, 0.03), smoothstep(0.72, 0.9, wear * 0.6 + grain * 0.4) * 0.6);
			else if (stuff == 2) diffuseColor.rgb = vec3(0.62, 0.62, 0.58);
			else diffuseColor.rgb = vec3(0.075, 0.095, 0.07) * (0.8 + 0.4 * wear);
			#ifdef LAKE_PIER
			// Old wood goes silver in the sun and green where the water reaches it.
			float over = vCity.y - ${LEVEL.toFixed(3)};
			diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.06, 0.028), smoothstep(0.22, 0.02, over + (wear - 0.5) * 0.1) * 0.85);
			#endif`,
		rough: 'roughnessFactor = stuff == 1 ? 0.45 : stuff == 2 ? 0.5 : 0.5 + 0.35 * grain;',
		glow: 'if (stuff == 2) totalEmissiveRadiance += vec3(1.0, 0.72, 0.4) * uNight * 14.0;'
	});
	const inner = it.onBeforeCompile;
	it.onBeforeCompile = (shader, renderer) => {
		inner.call(it, shader, renderer);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nattribute float stuff;\nvarying float vStuff;\nvarying vec3 vOwn;'
			)
			.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\nvStuff = stuff;\nvOwn = position;'
			);
	};
	it.customProgramCacheKey = () => `lake-furniture-${key}`;
	return it;
}

export function buildFurniture({ plan }: LakeKit): Part {
	const object = new Group();
	object.name = 'furniture';
	const things = material(PAINT.bench, 'things');
	const wood = material(PAINT.plank, 'pier');
	wood.defines = { ...wood.defines, LAKE_PIER: 1 };
	const at = (x: number, z: number, turn: number): Spot => ({
		...{ x, y: groundAt(x, z) - 0.01, z, turn, size: 1, shape: 0 }
	});
	const { spots, rails } = posts(plan);
	const sets = [
		new Scatter(
			BENCHES.map((b) => at(b.x, b.z, b.turn)),
			[bench()],
			things,
			220,
			{ most: 120, name: 'benches' }
		),
		new Scatter(
			LAMPS.map(([x, z]) => at(x, z, 0)),
			[lamp()],
			things,
			420,
			{ most: 60, name: 'lamps' }
		),
		new Scatter(
			BINS.map(([x, z]) => at(x, z, chance(x, z) * 6)),
			[bin()],
			things,
			160,
			{ most: 40, name: 'bins' }
		),
		new Scatter(spots, [post()], things, 90, { most: 260, name: 'posts' })
	];
	const still = [new Mesh(piers(), wood)];
	if (rails.length) still.push(new Mesh(railing(rails), things));
	for (const mesh of still) {
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.matrixAutoUpdate = false;
	}
	object.add(...sets.map((s) => s.group), ...still);
	return {
		layer: 'trees',
		object,
		update(frame: Frame) {
			for (const set of sets) set.update(frame);
		},
		dispose() {
			for (const set of sets) set.dispose();
			for (const mesh of still) mesh.geometry.dispose();
			things.dispose();
			wood.dispose();
		}
	};
}
