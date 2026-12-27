// The hill of the Monopteros. It is made ground, heaped up for the temple in 1836, and the baked
// terrain is far too coarse to hold it, so it is told here as a sum: whoever walks up asks
// hillAt(), and this file draws the grass on it.
import { BufferAttribute, BufferGeometry, MeshStandardMaterial } from 'three';
import type { Pt } from '../../city/geo';
import { dug, toCut } from '../places/hill/ways';
import { weathered } from '../surface';

export const HILL = {
	at: [1148.7, -1387.8] as Pt,
	/** Published as about 15 metres; the flat top and the foot are by eye. */
	high: 14,
	top: 8.5,
	/** It runs out further to the west, where people sit on the meadow and look at the towers. */
	foot: (turn: number) => 44 + 10 * Math.cos(turn - Math.PI) ** 2 * (Math.cos(turn) < 0 ? 1 : 0)
};
export const HILL_REACH = 56;

/** The heap as it was made, without its ways. */
function heap(x: number, z: number): number {
	const [u, v] = [x - HILL.at[0], z - HILL.at[1]];
	const far = Math.hypot(u, v);
	if (far > HILL_REACH) return 0;
	const foot = HILL.foot(Math.atan2(v, u));
	const t = Math.min(Math.max((far - HILL.top) / (foot - HILL.top), 0), 1);
	return HILL.high * (1 - t * t * (3 - 2 * t));
}
/** Metres the hill adds to the land at a place. */
export function hillAt(x: number, z: number): number {
	if (Math.abs(x - HILL.at[0]) > HILL_REACH || Math.abs(z - HILL.at[1]) > HILL_REACH) return 0;
	return dug(x, z, heap);
}

/** The longest side a triangle may have where a way is dug in. */
const FINE = 0.7;
/**
 * Cuts the triangles beside the ways smaller and leaves the rest of the lawn as it is. Every edge
 * is cut or not by its own two ends alone, so neighbours agree and no gap opens between them.
 */
function finer(at: Pt[], index: number[]): number[] {
	let now = index;
	for (let pass = 0; pass < 3; pass++) {
		const cut = new Map<number, number>();
		const middle = (a: number, b: number): number => {
			const key = Math.min(a, b) * 65536 + Math.max(a, b);
			const known = cut.get(key);
			if (known !== undefined) return known;
			const [p, q] = [at[a]!, at[b]!];
			const [x, z] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
			const long = Math.hypot(p[0] - q[0], p[1] - q[1]);
			const made = long > FINE && toCut(x, z) < long / 2 ? at.push([x, z]) - 1 : -1;
			cut.set(key, made);
			return made;
		};
		const next: number[] = [];
		for (let i = 0; i < now.length; i += 3) {
			const p = [now[i]!, now[i + 1]!, now[i + 2]!];
			const m = [middle(p[0]!, p[1]!), middle(p[1]!, p[2]!), middle(p[2]!, p[0]!)];
			// Round the triangle by its corners and the cuts between them, from one cut to the next.
			const ring = p.flatMap((corner, k) => (m[k]! < 0 ? [corner] : [corner, m[k]!]));
			if (ring.length === 6) next.push(m[0]!, m[1]!, m[2]!);
			const from = ring.length === 6 ? -1 : Math.max(ring.indexOf(Math.max(...m)), 0);
			if (from < 0) next.push(p[0]!, m[0]!, m[2]!, m[0]!, p[1]!, m[1]!, m[2]!, m[1]!, p[2]!);
			else
				for (let k = 1; k + 1 < ring.length; k++)
					next.push(
						ring[from]!,
						ring[(from + k) % ring.length]!,
						ring[(from + k + 1) % ring.length]!
					);
		}
		now = next;
	}
	return now;
}

/** Its slope as one sheet that ends flush with the meadow. */
export function hillShape(land: (x: number, z: number) => number): BufferGeometry {
	const [rings, sides] = [30, 72];
	const at: Pt[] = [];
	const index: number[] = [];
	const [cx, cz] = HILL.at;
	const high = (x: number, z: number) => {
		const far = Math.hypot(x - cx, z - cz);
		// Its last metres dive under the meadow, so no edge can be seen there.
		return land(x, z) + hillAt(x, z) - 0.25 * Math.max(far / HILL_REACH - 0.86, 0) * 8;
	};
	for (let i = 0; i <= rings; i++)
		for (let k = 0; k < sides; k++) {
			const a = (k / sides) * Math.PI * 2;
			const r = (i / rings) * HILL_REACH;
			at.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
			if (i === rings) continue;
			// All corners of the innermost ring are one and the same place.
			const [p, q] = [i * sides + k, i ? i * sides + ((k + 1) % sides) : 0];
			if (i) index.push(p, q, p + sides);
			index.push(q, i * sides + sides + ((k + 1) % sides), p + sides);
		}
	const fine = finer(at, index);
	const pos = new Float32Array(at.length * 3);
	const nor = new Float32Array(at.length * 3);
	at.forEach(([x, z], i) => {
		pos.set([x, high(x, z), z], i * 3);
		const [dx, dz] = [high(x + 0.25, z) - high(x - 0.25, z), high(x, z + 0.25) - high(x, z - 0.25)];
		const l = Math.hypot(dx, 0.5, dz);
		nor.set([-dx / l, 0.5 / l, -dz / l], i * 3);
	});
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(pos, 3));
	g.setAttribute('normal', new BufferAttribute(nor, 3));
	g.setIndex(fine);
	return g;
}

/** Short park grass: clumps, dry patches, and the bare track people have worn straight up. */
export const hillGrass = (): MeshStandardMaterial =>
	weathered(new MeshStandardMaterial({ color: 0x5d6b35, roughness: 1 }), {
		soak: 0.35,
		colour: /* glsl */ `
			vec2 hill = vCity.xz - vec2(${HILL.at[0]}, ${HILL.at[1]});
			float clump = cityNoise(vCity.xz * 5.3), wide = cityNoise(vCity.xz * 0.21);
			// Tufts at three sizes, each turned against the last, so no weave can be seen in them.
			vec2 a = mat2(0.8, 0.6, -0.6, 0.8) * vCity.xz, b = mat2(0.28, 0.96, -0.96, 0.28) * vCity.xz;
			float px = length(fwidth(vCity.xz));
			float tuft = cityNoise(a * 13.0) + 0.6 * cityNoise(b * 29.0) + 0.4 * cityNoise(a * 71.0);
			float blade = mix(0.5, tuft * 0.5, 1.0 - smoothstep(0.012, 0.06, px));
			diffuseColor.rgb *= 0.62 + 0.4 * wide + 0.22 * clump + 0.7 * (blade - 0.5);
			diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.2, 0.09), 0.45 * smoothstep(0.55, 0.85, wide));
			float worn = abs(hill.y - hill.x * 0.35 + 1.2 * sin(hill.x * 0.21));
			float bare = (1.0 - smoothstep(0.4, 1.3, worn + 0.8 * clump)) * step(hill.x, -7.0);
			diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.165, 0.115), 0.75 * bare);`
	});
